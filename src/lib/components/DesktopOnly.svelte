<script module lang="ts">
	export type DesktopOnlyLabels = {
		/** The subject of the heading when no `what` is given. */
		what: string;
		/** Heading, given what needs the larger screen (the `what` prop, or `labels.what`). */
		heading: (what: string) => string;
		/** The sentence under the heading. */
		description: string;
		/** Text of the button that copies the page address. */
		copyLink: string;
		/** Text of the button that opens the system share sheet. */
		share: string;
		/** Toast after the address was copied. */
		copied: string;
		/** Toast when copying failed, giving the address to copy by hand. */
		copyFailed: (url: string) => string;
	};
	const DEFAULTS: DesktopOnlyLabels = {
		what: 'This',
		heading: (what) => `${what} needs a larger screen`,
		description: 'Open this page on a computer or a larger tablet to use it.',
		copyLink: 'Copy link',
		share: 'Share',
		copied: 'Link copied',
		copyFailed: (url) => `Copy this link: ${url}`
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import EmptyState from './EmptyState.svelte';
	import Button from './Button.svelte';
	import { device } from '../device.svelte.js';
	import { toasts } from '../toast.svelte.js';

	let {
		what,
		when,
		title,
		description,
		children,
		summary,
		copyAttrs,
		shareAttrs,
		labels,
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
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DesktopOnlyLabels>;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'title'> = $props();

	const L = useLabels('DesktopOnly', DEFAULTS, () => labels);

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
			toasts.success(L.copied);
		} catch {
			toasts.warning(L.copyFailed(url), 10000);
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
		<EmptyState title={title ?? L.heading(what ?? L.what)} description={description ?? L.description} icon="info">
			{#snippet actions()}
				<Button variant="outlined" icon="link" onclick={copyLink} {...copyAttrs}>{L.copyLink}</Button>
				<span hidden={!canShare}><Button variant="outlined" icon="share" onclick={share} {...shareAttrs}>{L.share}</Button></span>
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
