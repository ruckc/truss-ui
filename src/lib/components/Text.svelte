<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		as = 'p',
		size = 'md',
		tone = 'default',
		mono = false,
		numeric = false,
		wrap = 'normal',
		class: klass = '',
		children,
		...rest
	}: {
		as?: string;
		size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
		tone?: 'default' | 'muted' | 'primary' | 'success' | 'warning' | 'danger';
		/** Monospace (`--tr-font-mono`): ids, hashes, hosts. */
		mono?: boolean;
		/** Tabular figures, so digits line up in columns of numbers and counts. */
		numeric?: boolean;
		/** `anywhere` lets a long unbreakable value (a token, hash or URL) wrap at any character instead of overflowing a narrow container; the default wraps at word boundaries only. */
		wrap?: 'normal' | 'anywhere';
		class?: string;
		children?: Snippet;
	} & HTMLAttributes<HTMLElement> = $props();
</script>

<svelte:element this={as} class="tx {klass}" data-size={size} data-tone={tone} data-mono={mono || undefined} data-numeric={numeric || undefined} data-wrap={wrap === 'anywhere' ? 'anywhere' : undefined} {...rest}>{@render children?.()}</svelte:element>

<style>
	.tx { margin: 0; line-height: var(--tr-leading-normal, 1.5); color: var(--tr-on-surface); font-size: var(--tr-text-md); }
	.tx[data-mono] { font-family: var(--tr-font-mono); }
	.tx[data-wrap='anywhere'] { overflow-wrap: anywhere; word-break: break-word; min-width: 0; }
	.tx[data-numeric] { font-variant-numeric: tabular-nums; }
	.tx[data-size='xs'] { font-size: var(--tr-text-xs); }
	.tx[data-size='sm'] { font-size: var(--tr-text-sm); }
	.tx[data-size='lg'] { font-size: var(--tr-text-lg); }
	.tx[data-size='xl'] { font-size: var(--tr-text-xl); }
	.tx[data-tone='muted'] { color: var(--tr-on-surface-variant); }
	.tx[data-tone='primary'] { color: var(--tr-primary-text, var(--tr-primary)); }
	.tx[data-tone='success'] { color: var(--tr-success-text, var(--tr-success)); }
	.tx[data-tone='warning'] { color: var(--tr-warning-text, var(--tr-warning)); }
	.tx[data-tone='danger'] { color: var(--tr-danger-text, var(--tr-danger)); }
</style>
