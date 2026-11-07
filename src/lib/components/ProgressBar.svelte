<script lang="ts">
	let {
		value,
		intent = 'primary',
		label,
		showValue = false,
		size = 'md'
	}: { value?: number; intent?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral'; label?: string; showValue?: boolean; size?: 'sm' | 'md' } = $props();
	const pct = $derived(value == null ? undefined : Math.min(100, Math.max(0, value)));
	const pctLabel = (p: number) => `${Math.round(p)}%`;
	const id = $props.id();
</script>

<div class="pb" data-intent={intent} data-size={size}>
	{#if label || showValue}
		<div class="meta"><span id="{id}-l">{label}</span>{#if showValue && pct != null}<span class="num">{pctLabel(pct)}</span>{/if}</div>
	{/if}
	<div class="bar" role="progressbar" aria-labelledby={label ? `${id}-l` : undefined} aria-label={label ? undefined : 'Progress'} aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct}>
		<div class="fill" data-indeterminate={pct == null} style:width={pct == null ? undefined : `${pct}%`}></div>
	</div>
</div>

<style>
	.pb { --c: var(--tr-primary); }
	.pb[data-intent='success'] { --c: var(--tr-success); }
	.pb[data-intent='warning'] { --c: var(--tr-warning); }
	.pb[data-intent='danger'] { --c: var(--tr-danger); }
	.pb[data-intent='neutral'] { --c: var(--tr-on-surface-variant); }
	.meta { display: flex; justify-content: space-between; margin-bottom: 4px; font-size: var(--tr-text-sm); font-weight: 600; color: var(--tr-on-surface-variant); }
	.num { font-variant-numeric: tabular-nums; color: var(--tr-on-surface); }
	.bar { position: relative; height: 6px; overflow: hidden; border-radius: 3px; background: var(--tr-surface-container-highest); }
	.pb[data-size='sm'] .bar { height: 4px; }
	.fill { height: 100%; border-radius: inherit; background: var(--c); transition: width var(--tr-dur) var(--tr-ease); }
	.fill[data-indeterminate='true'] { position: absolute; width: 40%; animation: slide 1.2s var(--tr-ease) infinite; }
	@keyframes slide { from { left: -40%; } to { left: 100%; } }
</style>
