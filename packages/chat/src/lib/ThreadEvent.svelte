<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { setCommentList } from './internal/comment-context.js';
	import { Icon, RelativeTime, type IconSource, type Intent, type TimeValue } from '@ruckc/truss-ui';

	let {
		text,
		intent = 'neutral',
		icon,
		time,
		timeFormat = 'long',
		class: klass = '',
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLLIElement>, 'children' | 'class'> & {
		/** The status text, e.g. "Solution shared" or "Merged". Used when `children` is not given. */
		text?: string;
		/** Colour of the icon. The meaning is in the text and icon, not the colour alone. */
		intent?: Intent;
		/** The icon. Defaults to one that fits the intent (a tick for `success`, a warning sign for `warning`, an error mark for `danger`, an info mark otherwise). */
		icon?: IconSource;
		/** When it happened (a `Date`, epoch ms or ISO string), shown with `RelativeTime` like a `Comment`'s. */
		time?: TimeValue;
		/** `long` is "3 days ago", `narrow` is "3d". */
		timeFormat?: 'long' | 'narrow';
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<li>`. `class` is added to it. */
		class?: string;
		/** The status content in place of `text`. */
		children?: Snippet;
	} = $props();

	setCommentList(false); // what this entry renders is inside its <li>, not a direct entry of the list

	const glyph = $derived(icon ?? (intent === 'success' ? 'success' : intent === 'warning' ? 'warning' : intent === 'danger' ? 'error' : 'info'));
</script>

<li {...rest} class={['ev', klass]} data-intent={intent}>
	<span class="icon"><Icon name={glyph} /></span>
	<span class="text">{#if children}{@render children()}{:else}{text}{/if}</span>
	{#if time !== undefined}<RelativeTime value={time} format={timeFormat} live class="time" />{/if}
</li>

<style>
	.ev { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tr-space-1) var(--tr-space-2); min-width: 0; max-width: 100%; padding-inline: var(--tr-space-2); color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }
	.icon { display: inline-flex; flex: none; color: var(--tr-on-surface-variant); }
	.text { min-width: 0; overflow-wrap: anywhere; }
	.ev :global(.time) { font-size: var(--tr-text-xs); }
	[data-intent='primary'] .icon { color: var(--tr-primary); }
	[data-intent='secondary'] .icon { color: var(--tr-secondary); }
	[data-intent='accent'] .icon { color: var(--tr-accent); }
	[data-intent='success'] .icon { color: var(--tr-success); }
	[data-intent='warning'] .icon { color: var(--tr-warning); }
	[data-intent='danger'] .icon { color: var(--tr-danger); }
</style>
