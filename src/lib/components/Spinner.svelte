<script lang="ts">
	let {
		size = 24,
		value,
		intent = 'primary',
		label = 'Loading'
	}: { size?: number; /** 0–100 for determinate; omit to spin. */ value?: number; intent?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral'; label?: string } = $props();
	const r = 10;
	const c = 2 * Math.PI * r;
</script>

<span class="sp" data-intent={intent} role="progressbar" aria-label={label} aria-valuemin={value == null ? undefined : 0} aria-valuemax={value == null ? undefined : 100} aria-valuenow={value}>
	<svg width={size} height={size} viewBox="0 0 24 24" data-spin={value == null}>
		<circle class="track" cx="12" cy="12" {r} />
		<circle class="arc" cx="12" cy="12" {r} stroke-dasharray={c} stroke-dashoffset={c * (1 - (value ?? 25) / 100)} />
	</svg>
</span>

<style>
	.sp { display: inline-flex; --c: var(--tr-primary); }
	.sp[data-intent='success'] { --c: var(--tr-success); }
	.sp[data-intent='warning'] { --c: var(--tr-warning); }
	.sp[data-intent='danger'] { --c: var(--tr-danger); }
	.sp[data-intent='neutral'] { --c: var(--tr-on-surface-variant); }
	circle { fill: none; stroke-width: 3; }
	.track { stroke: var(--tr-surface-container-highest); }
	.arc { stroke: var(--c); stroke-linecap: round; transform: rotate(-90deg); transform-origin: center; transition: stroke-dashoffset var(--tr-dur) var(--tr-ease); }
	svg[data-spin='true'] { animation: spin calc(0.8s * var(--tr-spin-factor)) linear infinite; }
	@keyframes spin { to { transform: rotate(360deg); } }
</style>
