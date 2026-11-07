<script lang="ts">
	import { mount, unmount, flushSync, onMount, tick } from 'svelte';
	import { builders } from '../../harness/components';
	import { hs } from '../../harness/state.svelte';
	import { audit } from '../../harness/audit';
	import { toasts, hotkeys, commands, dialogs, fuzzyScore } from '#lib';
	import * as date from '#lib/date.js';
	import * as time from '#lib/time.js';
	import * as duration from '#lib/duration.js';
	import * as color from '#lib/color.js';
	import * as tableExport from '#lib/table-export.js';
	import * as keys from '#lib/keys.js';
	import * as routing from '../../../packages/graph/src/lib/routing';
	import * as gridLayout from '#lib/grid-layout.js';
	import * as graphLayout from '../../../packages/graph/src/lib/layout';

	let stage: HTMLDivElement;
	let inst: Record<string, any> | null = null;
	let ready = $state(false);

	function clear() {
		if (inst) { try { unmount(inst); } catch { /* already gone */ } inst = null; }
		stage?.replaceChildren();
		// the toast store is page-global: drop toasts left by an earlier test (e.g. a DataTable copy confirmation)
		for (const t of [...toasts.items]) toasts.dismiss(t.id);
		hs.reset();
	}

	onMount(() => {
		(window as any).__h = {
			names: () => Object.keys(builders),
			async mount(name: string, combo: Record<string, unknown> = {}, opts: { width?: number } = {}) {
				const b = builders[name];
				if (!b) throw new Error(`No harness builder for ${name}`);
				clear();
				stage.style.width = `${opts.width ?? 900}px`;
				inst = mount(b.component, { target: stage, props: b.props(combo) });
				flushSync();
				await tick();
				await new Promise((r) => setTimeout(r, b.settle ?? 0));
				return true;
			},
			clear,
			/** call an exported function of the mounted component (e.g. Graph's `zoomTo`) */
			call: (method: string, ...args: unknown[]) => inst?.[method]?.(...args),
			/** clear + restore the stage's default styling */
			reset() { clear(); stage.style.cssText = 'padding: 24px; min-height: 200px;'; document.documentElement.removeAttribute('data-theme'); },
			state: () => hs.snapshot(),
			audit: () => audit(stage),
			theme: (t: 'light' | 'dark' | 'system') => { if (t === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; },
			/** the shared stores, for tests that drive them directly */
			api: { hotkeys, commands, dialogs, toasts, fuzzyScore },
			lib: { date, time, duration, color, tableExport, keys, routing, graphLayout, gridLayout }
		};
		ready = true;
		return () => { clear(); delete (window as any).__h; };
	});
</script>

<svelte:head><title>harness</title></svelte:head>
<div id="stage" bind:this={stage} data-ready={ready} style="padding: 24px; min-height: 200px;"></div>
