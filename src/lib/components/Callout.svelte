<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import Button from './Button.svelte';
	import type { IconName } from '../icons/paths.js';

	let {
		intent = 'primary',
		title,
		icon,
		onclose,
		children,
		actions
	}: {
		intent?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
		title?: string;
		icon?: IconName;
		/** Shows a dismiss button. */
		onclose?: () => void;
		children?: Snippet;
		actions?: Snippet;
	} = $props();
	const glyph = { primary: 'info', success: 'success', warning: 'warning', danger: 'error', neutral: 'info' } as const;
</script>

<div class="co" data-intent={intent} role={intent === 'danger' || intent === 'warning' ? 'alert' : 'note'}>
	<span class="ic"><Icon name={icon ?? glyph[intent]} size={20} /></span>
	<div class="body">
		{#if title}<div class="title">{title}</div>{/if}
		{#if children}<div class="text">{@render children()}</div>{/if}
		{#if actions}<div class="actions">{@render actions()}</div>{/if}
	</div>
	{#if onclose}<Button variant="minimal" intent="neutral" size="sm" icon="cross" aria-label="Dismiss" onclick={onclose} />{/if}
</div>

<style>
	.co { --c: var(--tr-primary); --cc: var(--tr-primary-container); --on: var(--tr-on-primary-container); display: flex; gap: 10px; padding: 10px 10px 10px 14px; position: relative; background: var(--cc); color: var(--on); border-radius: var(--tr-radius-md); overflow: hidden; }
	.co::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: var(--c); }
	.co[data-intent='success'] { --c: var(--tr-success); --cc: var(--tr-success-container); --on: var(--tr-on-success-container); }
	.co[data-intent='warning'] { --c: var(--tr-warning); --cc: var(--tr-warning-container); --on: var(--tr-on-warning-container); }
	.co[data-intent='danger'] { --c: var(--tr-danger); --cc: var(--tr-danger-container); --on: var(--tr-on-danger-container); }
	.co[data-intent='neutral'] { --c: var(--tr-outline); --cc: var(--tr-surface-container-high); --on: var(--tr-on-surface); }
	.ic { flex: none; margin-top: 1px; color: var(--c); }
	.co[data-intent='warning'] .ic, .co[data-intent='success'] .ic, .co[data-intent='danger'] .ic { color: var(--on); }
	.body { flex: 1; min-width: 0; }
	.title { font-weight: 700; }
	.text { line-height: 1.45; }
	.title + .text { margin-top: 2px; }
	.actions { display: flex; gap: 8px; margin-top: 8px; }
</style>
