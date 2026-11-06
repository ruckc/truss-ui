<script lang="ts">
	let {
		variant = 'text',
		lines = 1,
		width,
		height
	}: { variant?: 'text' | 'rect' | 'circle'; lines?: number; width?: string | number; height?: string | number } = $props();
	const px = (v?: string | number) => (typeof v === 'number' ? `${v}px` : v);
</script>

<span class="sk-wrap" aria-hidden="true">
	{#each Array.from({ length: variant === 'text' ? lines : 1 }) as _, i}
		<span class="sk" data-variant={variant} style:width={px(width) ?? (variant === 'text' && lines > 1 && i === lines - 1 ? '60%' : undefined)} style:height={px(height)}></span>
	{/each}
</span>

<style>
	.sk-wrap { display: flex; flex-direction: column; gap: 8px; }
	.sk { display: block; background: linear-gradient(90deg, var(--tr-surface-container-high) 25%, var(--tr-surface-container-highest) 50%, var(--tr-surface-container-high) 75%); background-size: 200% 100%; animation: shimmer 1.4s linear infinite; border-radius: var(--tr-radius-sm); }
	.sk[data-variant='text'] { height: 12px; }
	.sk[data-variant='rect'] { height: 80px; border-radius: var(--tr-radius-md); }
	.sk[data-variant='circle'] { width: 40px; height: 40px; border-radius: 50%; }
	@keyframes shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
	@media (prefers-reduced-motion: reduce) { .sk { animation: none; } }
</style>
