<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	/**
	 * A prose list: a real `ul` (or `ol` when `ordered`) with spacing and marker styling from tokens.
	 *
	 * Markers: `disc` (default) and `ordered` numbering use native `list-style-type`, so they are
	 * drawn by the browser. `check` and `dash` hide the native marker and draw one with `::before`.
	 * `none` removes it. Ordered lists always number their items; `marker="none"` removes the numbers.
	 * When the marker is removed or replaced (`check`, `dash`, `none`), `role="list"` is set so
	 * Safari and VoiceOver still announce the list.
	 *
	 * Customise with CSS custom properties on the list or any ancestor:
	 * `--tr-list-marker-color` (default `--tr-primary`) and `--tr-list-indent` (default `1.25rem`;
 * with `marker="none"` the indent defaults to 0, and setting `--tr-list-indent` overrides it).
	 * The default marker colour is the primary token, which reaches at least 3:1 contrast against
	 * `--tr-surface` in both the light and the dark theme. A custom colour must meet that bar too.
	 *
	 * `ListItem`s can open with a bold lead-in (`lead`). `leadWeight` sets its weight, and
	 * `--tr-list-lead-color` (default `--tr-on-surface`) sets its colour.
	 */
	let {
		ordered = false,
		marker = 'disc',
		gap = 2,
		size = 'md',
		leadWeight = 'semibold',
		class: klass = '',
		children,
		...rest
	}: {
		/** Render an `ol` with numbered items instead of a `ul`. */
		ordered?: boolean;
		/**
		 * Marker style. Ordered lists number their items, so only `none` changes them.
		 * With `marker="none"` the indent defaults to 0; set `--tr-list-indent` to override.
		 */
		marker?: 'disc' | 'check' | 'dash' | 'none';
		/** Space between items, from the `--tr-space-*` scale. */
		gap?: 1 | 2 | 3 | 4 | 5 | 6;
		size?: 'sm' | 'md';
		/** Weight of `ListItem` lead-ins: `medium` (500), `semibold` (600, the default) or `bold` (700). */
		leadWeight?: 'medium' | 'semibold' | 'bold';
		class?: string;
		/** `ListItem`s, or plain `li` elements. */
		children?: Snippet;
	} & HTMLAttributes<HTMLUListElement | HTMLOListElement> = $props();

	const effective = $derived(ordered ? (marker === 'none' ? 'none' : 'decimal') : marker);
	const customMarker = $derived(effective === 'check' || effective === 'dash' || effective === 'none');
</script>

<svelte:element
	this={ordered ? 'ol' : 'ul'}
	class="list {klass}"
	role={customMarker ? 'list' : undefined}
	data-marker={effective}
	data-size={size}
	data-gap={gap}
	data-lead-weight={leadWeight}
	{...rest}
>
	{@render children?.()}
</svelte:element>

<style>
	.list {
		margin: 0;
		padding: 0 0 0 var(--tr-list-indent, 1.25rem);
		color: var(--tr-on-surface);
		font-size: var(--tr-text-md);
		line-height: 1.5;
		list-style-position: outside;
	}
	.list[data-size='sm'] { font-size: var(--tr-text-sm); }

	/* lead-in weight, read by ListItem's .lead */
	.list[data-lead-weight='medium'] { --tr-list-lead-weight: 500; }
	.list[data-lead-weight='semibold'] { --tr-list-lead-weight: 600; }
	.list[data-lead-weight='bold'] { --tr-list-lead-weight: 700; }

	.list[data-marker='disc'] { list-style-type: disc; }
	.list[data-marker='decimal'] { list-style-type: decimal; }
	.list[data-marker='none'],
	.list[data-marker='check'],
	.list[data-marker='dash'] { list-style-type: none; }

	/* no marker, no indent by default: --tr-list-indent still overrides */
	.list[data-marker='none'] { padding-left: var(--tr-list-indent, 0); }

	/* the native marker takes the marker colour */
	.list[data-marker='disc'] > :global(li)::marker,
	.list[data-marker='decimal'] > :global(li)::marker {
		color: var(--tr-list-marker-color, var(--tr-primary));
	}

	/* spacing: space between items, from the token scale */
	.list > :global(li + li) { margin-block-start: var(--tr-list-gap, 0); }
	.list[data-gap='1'] { --tr-list-gap: var(--tr-space-1); }
	.list[data-gap='2'] { --tr-list-gap: var(--tr-space-2); }
	.list[data-gap='3'] { --tr-list-gap: var(--tr-space-3); }
	.list[data-gap='4'] { --tr-list-gap: var(--tr-space-4); }
	.list[data-gap='5'] { --tr-list-gap: var(--tr-space-5); }
	.list[data-gap='6'] { --tr-list-gap: var(--tr-space-6); }

	/* drawn markers for check and dash */
	.list > :global(li) { position: relative; }
	.list[data-marker='check'] > :global(li)::before,
	.list[data-marker='dash'] > :global(li)::before {
		content: '';
		position: absolute;
		left: calc(-1 * var(--tr-list-indent, 1.25rem));
		top: 0.3em;
		width: 1em;
		height: 1em;
		background-color: var(--tr-list-marker-color, var(--tr-primary));
	}
	.list[data-marker='check'] > :global(li)::before {
		width: 0.9em;
		height: 0.9em;
		top: 0.3em;
		-webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3 8.5l3.2 3L13 4.5' fill='none' stroke='%23000' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / contain no-repeat;
		mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3 8.5l3.2 3L13 4.5' fill='none' stroke='%23000' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / contain no-repeat;
	}
	.list[data-marker='dash'] > :global(li)::before {
		left: calc(-1 * var(--tr-list-indent, 1.25rem) + 0.1em);
		top: 0.7em;
		width: 0.8em;
		height: 2px;
	}
</style>
