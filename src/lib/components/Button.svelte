<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import type { IconName } from '../icons/paths.js';

	type Props = Omit<HTMLButtonAttributes, 'children'> & {
		variant?: 'filled' | 'tonal' | 'outlined' | 'minimal';
		intent?: 'primary' | 'neutral' | 'success' | 'warning' | 'danger';
		size?: 'sm' | 'md' | 'lg';
		icon?: IconName;
		rightIcon?: IconName;
		loading?: boolean;
		href?: string;
		children?: Snippet;
	};

	let {
		variant = 'filled',
		intent = 'primary',
		size = 'md',
		icon,
		rightIcon,
		loading = false,
		href,
		type = 'button',
		disabled,
		class: klass = '',
		children,
		...rest
	}: Props = $props();

	const iconPx = $derived(size === 'lg' ? 20 : 16) as 16 | 20;
</script>

{#snippet content()}
	{#if loading}<span class="spinner" aria-hidden="true"></span>{:else if icon}<Icon name={icon} size={iconPx} />{/if}
	{#if children}<span class="label">{@render children()}</span>{/if}
	{#if rightIcon}<Icon name={rightIcon} size={iconPx} />{/if}
{/snippet}

{#if href && !disabled && !loading}
	<a class="tr-btn {klass}" data-variant={variant} data-intent={intent} data-size={size} data-icon-only={!children} {href} {...rest as Record<string, unknown>}>
		{@render content()}
	</a>
{:else}
	<button
		class="tr-btn {klass}"
		data-variant={variant}
		data-intent={intent}
		data-size={size}
		data-icon-only={!children}
		{type}
		disabled={disabled || loading}
		aria-busy={loading || undefined}
		{...rest}
	>
		{@render content()}
	</button>
{/if}

<style>
	.tr-btn {
		--c: var(--tr-primary);
		--on: var(--tr-on-primary);
		--cc: var(--tr-primary-container);
		--on-cc: var(--tr-on-primary-container);
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		height: var(--tr-control-h);
		min-width: var(--tr-control-h);
		padding: 0 12px;
		border: 1px solid transparent;
		border-radius: var(--tr-radius-sm);
		font: 600 var(--tr-text-md) / 1 var(--tr-font-sans);
		text-decoration: none;
		white-space: nowrap;
		cursor: pointer;
		user-select: none;
		transition:
			background-color var(--tr-dur) var(--tr-ease),
			box-shadow var(--tr-dur) var(--tr-ease),
			transform var(--tr-dur-fast) var(--tr-ease);
	}
	.tr-btn[data-size='sm'] { height: var(--tr-control-h-sm); min-width: var(--tr-control-h-sm); padding: 0 8px; font-size: var(--tr-text-sm); }
	.tr-btn[data-size='lg'] { height: var(--tr-control-h-lg); min-width: var(--tr-control-h-lg); padding: 0 16px; font-size: var(--tr-text-lg); }
	.tr-btn[data-icon-only='true'] { padding: 0; }

	.tr-btn[data-intent='neutral'] { --c: var(--tr-on-surface); --on: var(--tr-surface); --cc: var(--tr-surface-container-high); --on-cc: var(--tr-on-surface); }
	.tr-btn[data-intent='success'] { --c: var(--tr-success); --on: var(--tr-on-success); --cc: var(--tr-success-container); --on-cc: var(--tr-on-success-container); }
	.tr-btn[data-intent='warning'] { --c: var(--tr-warning); --on: var(--tr-on-warning); --cc: var(--tr-warning-container); --on-cc: var(--tr-on-warning-container); }
	.tr-btn[data-intent='danger'] { --c: var(--tr-danger); --on: var(--tr-on-danger); --cc: var(--tr-danger-container); --on-cc: var(--tr-on-danger-container); }

	/* Primary filled: solid, high contrast */
	.tr-btn[data-variant='filled'] { background: var(--c); color: var(--on); box-shadow: var(--tr-elevation-1); }
	.tr-btn[data-variant='filled']:hover:not(:disabled) { background: color-mix(in srgb, var(--on) 10%, var(--c)); }
	/* Tonal: low-contrast container, strong label — dense toolbars */
	.tr-btn[data-variant='tonal'] { background: var(--cc); color: var(--on-cc); }
	.tr-btn[data-variant='tonal']:hover:not(:disabled) { background: color-mix(in srgb, var(--on-cc) 10%, var(--cc)); }
	/* Outlined: precise 1px border */
	.tr-btn[data-variant='outlined'] { border-color: var(--tr-outline); color: var(--c); background: transparent; }
	.tr-btn[data-variant='outlined']:hover:not(:disabled) { background: color-mix(in srgb, var(--c) 8%, transparent); }
	.tr-btn[data-variant='minimal'] { color: var(--c); background: transparent; }
	.tr-btn[data-variant='minimal']:hover:not(:disabled) { background: color-mix(in srgb, var(--c) 10%, transparent); }

	.tr-btn:active:not(:disabled) { transform: scale(0.98); }
	.tr-btn:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.tr-btn:disabled { opacity: 0.45; cursor: not-allowed; box-shadow: none; }

	.spinner {
		width: 14px; height: 14px; border-radius: 50%;
		border: 2px solid currentColor; border-right-color: transparent;
		animation: spin 0.7s linear infinite;
	}
	@keyframes spin { to { transform: rotate(360deg); } }
</style>
