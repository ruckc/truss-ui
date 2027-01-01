// #274: translatable built-in strings on the server. setLabels is per request (two languages rendered one after the other, and
// interleaved, never share state), configureLabels is app-wide, and the precedence is prop > context > configureLabels > English.
import { after, before, afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';

let vite, labels, render, Probe, Page, Outer, MergeView;
before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	labels = await vite.ssrLoadModule('/src/lib/labels.ts');
	({ render } = await vite.ssrLoadModule('svelte/server'));
	Probe = (await vite.ssrLoadModule('/src/routes/__labels/Probe.svelte')).default;
	Page = (await vite.ssrLoadModule('/src/routes/__labels/+page.svelte')).default;
	Outer = (await vite.ssrLoadModule('/src/routes/__labels/Outer.svelte')).default;
	MergeView = (await vite.ssrLoadModule('/packages/code/src/lib/MergeView.svelte')).default;
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});
afterEach(() => labels.resetLabels());

const html = (props, C = Probe) => render(C, { props }).body;
const FR = ['aria-label="Fil d’Ariane"', 'aria-label="Pagination des résultats"', 'aria-label="Page précédente"', 'aria-label="Page 3"', 'aria-label="Fermer la boîte de dialogue"', 'Terminé'];
const EN = ['aria-label="Breadcrumb"', 'aria-label="Pagination"', 'aria-label="Previous page"', 'aria-label="Page 3"', 'aria-label="Close dialog"', 'Done'];

describe('labels on the server', () => {
	test('two requests in two languages do not share state', () => {
		const fr1 = html({ lang: 'fr' }), en = html({ lang: 'en' }), fr2 = html({ lang: 'fr' });
		for (const s of FR) assert.ok(fr1.includes(s), `fr: ${s}`);
		for (const s of EN) assert.ok(en.includes(s), `en: ${s}`);
		assert.equal(fr1, fr2);
		assert.doesNotMatch(en, /Fil d’Ariane|Fermer|Terminé|précédente/);
		assert.doesNotMatch(fr1, /Previous page|Close dialog|Breadcrumb|>Done</);
		// the function-valued labels: the summary has the French word order and a French "sur"
		assert.match(fr1, />11–20 sur 95</);
		assert.match(en, />11–20 of 95</);
	});

	test('the test page renders both languages side by side', () => {
		const page = html({}, Page);
		assert.match(page, /data-lang="fr"[\s\S]*Pagination des résultats[\s\S]*data-lang="en"[\s\S]*aria-label="Pagination"/);
	});

	test('precedence: labels prop > setLabels > configureLabels > English', () => {
		labels.configureLabels({ Dialog: { close: 'Schließen' }, Pagination: { next: 'Weiter' } });
		const none = html({ lang: 'none' });
		assert.match(none, /aria-label="Schließen"/);
		assert.match(none, /aria-label="Weiter"/);
		assert.match(none, /aria-label="Previous page"/); // not configured: English
		const fr = html({ lang: 'fr' });
		assert.match(fr, /aria-label="Fermer la boîte de dialogue"/); // the context wins over the app-wide config
		assert.match(fr, /aria-label="Page suivante"/);
		const prop = html({ lang: 'fr', dialogLabels: { close: 'Zu' } });
		assert.match(prop, /aria-label="Zu"/); // the prop wins over both
		assert.match(prop, /aria-label="Page suivante"/);
	});

	test('configureLabels merges per component over earlier calls; resetLabels clears', () => {
		labels.configureLabels({ Pagination: { next: 'A', previous: 'B' } });
		labels.configureLabels({ Pagination: { next: 'C' } });
		const merged = html({ lang: 'none' });
		assert.match(merged, /aria-label="C"/);
		assert.match(merged, /aria-label="B"/);
		labels.resetLabels();
		assert.match(html({ lang: 'none' }), /aria-label="Next page"/);
	});

	test('a nested setLabels merges over its parent: only its own keys change', () => {
		const out = html({}, Outer);
		assert.match(out, /aria-label="Fermer \(imbriqué\)"/);
		assert.match(out, /aria-label="Pagination des résultats"/);
		assert.match(out, /aria-label="Page suivante"/);
	});

	test('setLabels takes a function, read each time a label is used', async () => {
		const Reactive = (await vite.ssrLoadModule('/src/routes/__labels/Reactive.svelte')).default;
		assert.match(html({ lang: 'fr' }, Reactive), /aria-label="Fermer"/);
		assert.match(html({ lang: 'en' }, Reactive), /aria-label="Close"/);
	});

	test('a companion package (chat) and the core share the same app-wide state', () => {
		labels.configureLabels({ ToolCall: { completed: 'Fertig', status: 'Zustand' } });
		assert.match(html({ lang: 'none' }), /Fertig/);
	});

	test('labelFor and resolveLabels read the app-wide labels for code outside a component', () => {
		assert.equal(labels.labelFor('DragDrop', 'picked', 'Picked up'), 'Picked up');
		labels.configureLabels({ DragDrop: { picked: 'Saisi' } });
		assert.equal(labels.labelFor('DragDrop', 'picked', 'Picked up'), 'Saisi');
		const d = { a: 'A', b: (n) => `${n} b` };
		assert.deepEqual(labels.resolveLabels('Nope', d), d);
		labels.configureLabels({ Nope: { a: 'X' } });
		assert.equal(labels.resolveLabels('Nope', d).a, 'X');
		assert.equal(labels.resolveLabels('Nope', d, { a: 'Y' }).a, 'Y');
		assert.equal(labels.resolveLabels('Nope', d).b(2), '2 b');
		labels.configureLabels({ Nope: undefined });
	});

	test('MergeView (truss-code) renders translated on the server too', () => {
		const out = html({ base: 'a\nb\n', ours: 'a\nO\n', theirs: 'a\nT\n', labels: { merge: 'Fusion', nextConflict: 'Suivant', ours: 'Nôtre' } }, MergeView);
		assert.match(out, /aria-label="Fusion"/);
		assert.match(out, /aria-label="Suivant"/);
		assert.match(out, /Nôtre/);
		labels.configureLabels({ MergeView: { previousConflict: 'Précédent' } });
		assert.match(html({ base: 'a\n', ours: 'b\n', theirs: 'c\n' }, MergeView), /aria-label="Précédent"/);
	});
});
