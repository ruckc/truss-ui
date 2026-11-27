<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	/**
	 * A marketing-style statistic: a large display-font value with a short label under it. A plain block with no
	 * surface and no role (put it in a `Card` or a `Grid`); the value comes first in reading order. For a dashboard
	 * tile with a delta and a sparkline, use `StatTile` from `@ruckc/truss-chart`.
	 */
	let {
		value,
		label,
		tone = 'default',
		size = 'md',
		align = 'start',
		class: klass = '',
		children,
		...rest
	}: {
		/** The big figure: a string, or a snippet for rich content such as `2,300<sup>+</sup>`. */
		value?: string | Snippet;
		/** The short caption under the value. The children render in the same place and win over `label`. */
		label?: string;
		/** `primary` colours the value with `--tr-primary-text`; `default` uses `--tr-on-surface`. */
		tone?: 'default' | 'primary';
		/** Value size: `md` uses `--tr-text-2xl`, `lg` uses `--tr-text-3xl`. */
		size?: 'md' | 'lg';
		/** Text alignment of the value and label. */
		align?: 'start' | 'center';
		/** Extra class names for the root element. */
		class?: string;
		/** The label, as rich content. */
		children?: Snippet;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children'> = $props();
</script>

<div class="stat {klass}" data-tone={tone} data-size={size} data-align={align} {...rest}>
	<div class="value">{#if typeof value === 'function'}{@render value()}{:else}{value}{/if}</div>
	<div class="label">{#if children}{@render children()}{:else}{label}{/if}</div>
</div>

<style>
	.stat { display: block; }
	.value {
		font-family: var(--tr-font-display, var(--tr-font-sans));
		font-size: var(--tr-text-stat, var(--tr-text-2xl));
		font-weight: var(--tr-display-weight, 700);
		font-variation-settings: var(--tr-display-axes, normal);
		line-height: var(--tr-leading-tight, 1.15);
		color: var(--tr-on-surface);
	}
	.stat[data-size='lg'] .value { font-size: var(--tr-text-stat-lg, var(--tr-text-3xl)); }
	.stat[data-tone='primary'] .value { color: var(--tr-primary-text, var(--tr-primary)); }
	.label { margin-top: var(--tr-space-1); font-family: var(--tr-stat-label-font, var(--tr-label-font, inherit)); font-size: var(--tr-stat-label-size, var(--tr-label-size, var(--tr-text-md))); letter-spacing: var(--tr-stat-label-tracking, var(--tr-label-tracking, inherit)); text-transform: var(--tr-stat-label-transform, var(--tr-label-transform, inherit)); line-height: var(--tr-leading-snug, 1.3); color: var(--tr-on-surface-variant); }
	.stat[data-align='center'] { text-align: center; }
</style>
