<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Breadcrumbs, Dialog, Drawer, Page, PageHeader, setPageNav } from '#lib';

	/**
	 * Page / PageHeader with a nav line (#275). `mode`: false (none), 'prop' (nav prop), 'context' (a layout's setPageNav), 'null' (nav={null} under a context), 'empty' (a context snippet that renders nothing until `go`).
	 * `both` also provides the context under a prop; `overlay` puts a second Page in a Dialog / Drawer; `go` (the button) changes the trail after mount.
	 */
	let { kind = 'Page', mode = false, both = false, overlay = 'none', leaf0 = 'Datasets', ...rest }: { leaf0?: string; kind?: 'Page' | 'PageHeader'; mode?: false | 'prop' | 'context' | 'null' | 'empty'; both?: boolean; overlay?: 'none' | 'dialog' | 'drawer'; [k: string]: any } = $props();

	// svelte-ignore state_referenced_locally
	let show = $state(mode !== 'empty');
	// svelte-ignore state_referenced_locally
	let leaf = $state(leaf0);
	const items = $derived([{ label: 'Home', href: '#home' }, { label: leaf }]);
	// svelte-ignore state_referenced_locally
	if (mode === 'context' || mode === 'null' || mode === 'empty' || both) setPageNav(trail);
	// svelte-ignore state_referenced_locally
	const nav: Snippet | null | undefined = mode === 'null' ? null : mode === 'prop' ? own : undefined;
	let open = $state(true);
</script>

{#snippet trail()}
	{#if show}<span data-testid="trail"><Breadcrumbs {items} /></span>{/if}
{/snippet}
{#snippet own()}<a href="#back" data-testid="own">Back to Projects</a>{/snippet}

<button type="button" data-testid="go" class="go" onclick={() => { show = true; leaf = 'Reports'; }}>go</button>
{#if kind === 'Page'}
	<Page title="Datasets" {nav} {...rest} />
{:else}
	<PageHeader title="Datasets" {nav} {...rest} />
{/if}
{#if overlay === 'dialog'}
	<Dialog bind:open title="Inside">
		<Page title="Inner" data-testid="inner-title" headerAttrs={{ 'data-testid': 'inner-hdr' }}><p>x</p></Page>
	</Dialog>
{:else if overlay === 'drawer'}
	<Drawer bind:open title="Inside">
		<Page title="Inner" data-testid="inner-title" headerAttrs={{ 'data-testid': 'inner-hdr' }}><p>x</p></Page>
	</Drawer>
{/if}

<style>
	.go { position: fixed; right: 0; bottom: 0; z-index: 5; }
</style>
