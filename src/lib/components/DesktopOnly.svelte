<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import EmptyState from './EmptyState.svelte';
	import Button from './Button.svelte';
	import { device } from '../device.svelte.js';
	import { toasts } from '../toast.svelte.js';

	let {
		what = 'This',
		when,
		title,
		description = 'Open this page on a computer or a larger tablet to use it.',
		children,
		summary,
		copyAttrs,
		shareAttrs,
		...rest
	}: {
		/** What needs the larger screen, as a sentence subject: `"The SQL workbench"` gives "The SQL workbench needs a larger screen". */
		what?: string;
		/**
		 * Whether the gate is closed (the screen is unsupported). While it is true the children are never mounted, so heavy bundles (a code editor) are not loaded.
		 * Unset, it follows `device.compactEditing`, and the children wait for the device to settle (right after hydration): the server and the first client render show nothing in their place, so a phone never mounts them even briefly.
		 */
		when?: boolean;
		/** Replaces the whole heading (`what` is then ignored). */
		title?: string;
		/** The sentence under the heading. */
		description?: string;
		/** The desktop content. Not mounted while `when` is true. */
		children: Snippet;
		/** An optional cheap, read-only view (a CodeBlock, an image) shown under the message while the gate is closed. */
		summary?: Snippet;
		/** Attributes for the Copy link button (`data-testid`, ...). */
		copyAttrs?: Omit<HTMLButtonAttributes, 'children'>;
		/** Attributes for the Share button. */
		shareAttrs?: Omit<HTMLButtonAttributes, 'children'>;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'title'> = $props();

	// Set in an effect, so the first client render (which may be a hydration) never reads the device store: the store can already
	// be settled by then (a page that awaited data first), and the server rendered it unsettled, which would mismatch.
	let mounted = $state(false);
	$effect(() => { mounted = true; });

	// unset `when`: decided by the device store once it has read the browser and the component has mounted; until then neither the gate nor the children
	const closed = $derived(when ?? (mounted && device.settled ? device.compactEditing : undefined));

	// the children only once the device is known to be supported: neither the gate nor the children before that
	const shown = $derived(closed === false ? children : undefined);

	// `navigator.share` only exists in some browsers, and not on the server: look after mount so hydration matches
	let canShare = $state(false);
	$effect(() => { canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'; });

	async function copyLink() {
		const url = location.href;
		try {
			await navigator.clipboard.writeText(url);
			toasts.success('Link copied');
		} catch {
			toasts.warning(`Copy this link: ${url}`, 10000);
		}
	}
	async function share() {
		try {
			await navigator.share({ title: document.title, url: location.href });
		} catch { /* the person dismissed the share sheet */ }
	}
</script>

{#if closed}
	<div {...rest} class={['gate', rest.class]} data-desktop-only>
		<EmptyState title={title ?? `${what} needs a larger screen`} {description} icon="info">
			{#snippet actions()}
				<Button variant="outlined" icon="link" onclick={copyLink} {...copyAttrs}>Copy link</Button>
				<span hidden={!canShare}><Button variant="outlined" icon="share" onclick={share} {...shareAttrs}>Share</Button></span>
			{/snippet}
		</EmptyState>
		{#if summary}<div class="summary">{@render summary()}</div>{/if}
	</div>
{/if}
{@render shown?.()}

<style>
	.gate { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
	.summary { min-width: 0; overflow: auto; }
</style>
