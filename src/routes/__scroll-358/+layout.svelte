<script lang="ts">
	// Test-only routes (tests/shell-scroll-358.spec.ts): a SvelteKit app whose root layout is a Shell (or an AppShell) driven by afterNavigate(shellNavigated).
	// Not part of the published site.
	import { afterNavigate, beforeNavigate, goto, pushState } from '$app/navigation';
	import { navigating } from '$app/state';
	import { onMount } from 'svelte';
	import { Shell, AppShell, shellNavigated } from '#lib';

	let { children } = $props();
	afterNavigate(shellNavigated);

	let panel = $state(false);
	let max = $state(false); // #360: a real maximized aside (main visibility:hidden under it)
	let spinner = $state(false);
	let off = $state(false);
	let app = $state(false);
	let cancel = false;
	beforeNavigate((nav) => { if (cancel) { cancel = false; nav.cancel(); } });
	onMount(() => {
		(window as any).__t358 = {
			goto, pushState, shellNavigated,
			panel: (v: boolean) => (panel = v), max: (v: boolean) => (max = v), spinner: (v: boolean) => (spinner = v), off: (v: boolean) => (off = v), app: (v: boolean) => (app = v),
			cancelNext: (v = true) => (cancel = v)
		};
		return () => delete (window as any).__t358;
	});
	const links: [string, string][] = [['to-a', '/__scroll-358/a/'], ['to-b', '/__scroll-358/b/'], ['to-b-sec3', '/__scroll-358/b/#sec-3'], ['to-sec3', '#sec-3'], ['to-sec4', '#sec-4'], ['to-slow', '/__scroll-358/slow/'], ['to-short', '/__scroll-358/short/'], ['to-late', '/__scroll-358/late/'], ['to-two', '/__scroll-358/two/']];
</script>

<div style="position: fixed; inset: 0;">
	{#if app}
		<AppShell name="Scroll 358" scrollRestoration={!off} hosts={false}>{@render body()}</AppShell>
	{:else}
		<Shell breakpoint={panel ? 99999 : 1} asideNarrow="panel" asideOpen={panel || max} asideMaximized={max} aside={panel || max ? asd : undefined} header={hdr} scrollRestoration={!off}>{@render body()}</Shell>
	{/if}
</div>
{#if app}{@render hdr()}{/if}

{#snippet body()}{#if spinner && navigating.to}<p data-testid="spinner">Loading…</p>{:else}{@render children()}{/if}{/snippet}
{#snippet hdr()}
	<nav style="display: flex; gap: 8px; padding: 4px; position: relative; z-index: 1;">{#each links as [id, href] (id)}<a {href} data-testid={id}>{id}</a>{/each}</nav>
{/snippet}
{#snippet asd()}<p>Panel</p>{/snippet}
