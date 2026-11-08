<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Icon } from '@ruckc/truss-ui';

	let {
		label,
		variant = 'progress',
		class: klass = '',
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'role'> & {
		/** The status text, e.g. "Starting…" or "Thinking…". Use `children` for richer content. */
		label?: string;
		/** `progress` shows a spinner and is announced politely (`role="status"`); `error` shows an error icon and is announced at once (`role="alert"`). */
		variant?: 'progress' | 'error';
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
		/** Status content, shown after `label`. */
		children?: Snippet;
	} = $props();
</script>

<div {...rest} class={['cs', klass]} data-variant={variant} role={variant === 'error' ? 'alert' : 'status'}>
	<span class="icon"><Icon name={variant === 'error' ? 'error' : 'refresh'} spin={variant === 'progress'} /></span>
	<span class="text">{label}{@render children?.()}</span>
</div>

<style>
	.cs { display: inline-flex; align-items: center; gap: var(--tr-space-2); max-width: 100%; color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }
	.icon { display: inline-flex; flex: none; color: var(--tr-primary); }
	.text { min-width: 0; overflow-wrap: anywhere; }
	[data-variant='error'] { color: var(--tr-danger); }
	[data-variant='error'] .icon { color: var(--tr-danger); }
</style>
