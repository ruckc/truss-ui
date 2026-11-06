<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		text,
		placement = 'top',
		delay = 350,
		children
	}: {
		text: string;
		placement?: 'top' | 'bottom' | 'left' | 'right';
		/** ms before showing on hover (focus shows immediately). */
		delay?: number;
		children: Snippet;
	} = $props();

	const id = $props.id();
	let open = $state(false);
	let ready = $state(false);
	let x = $state(0);
	let y = $state(0);
	let host: HTMLSpanElement;
	let tip = $state<HTMLDivElement>();
	let timer: ReturnType<typeof setTimeout>;

	const show = (now = false) => { clearTimeout(timer); timer = setTimeout(() => (open = true), now ? 0 : delay); };
	const hide = () => { clearTimeout(timer); open = false; ready = false; };
	$effect(() => () => clearTimeout(timer));

	$effect(() => {
		if (!open || !tip) return;
		const r = host.getBoundingClientRect();
		const t = tip.getBoundingClientRect();
		let p = placement;
		if (p === 'top' && r.top < t.height + 10) p = 'bottom';
		else if (p === 'bottom' && r.bottom + t.height + 10 > innerHeight) p = 'top';
		else if (p === 'left' && r.left < t.width + 10) p = 'right';
		else if (p === 'right' && r.right + t.width + 10 > innerWidth) p = 'left';
		const cx = r.left + r.width / 2 - t.width / 2, cy = r.top + r.height / 2 - t.height / 2;
		const pos = { top: [cx, r.top - t.height - 6], bottom: [cx, r.bottom + 6], left: [r.left - t.width - 6, cy], right: [r.right + 6, cy] }[p];
		x = Math.min(Math.max(4, pos[0]), innerWidth - t.width - 4);
		y = Math.max(4, pos[1]);
		ready = true;
	});
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && open && hide()} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<span class="host" bind:this={host} onpointerenter={() => show()} onpointerleave={hide} onfocusin={() => show(true)} onfocusout={hide} onpointerdown={hide} aria-describedby={open ? id : undefined}>
	{@render children()}
</span>
{#if open}
	<div class="tip" role="tooltip" {id} bind:this={tip} style:left="{x}px" style:top="{y}px" data-ready={ready}>{text}</div>
{/if}

<style>
	.host { display: inline-flex; }
	.tip {
		position: fixed; z-index: 200; max-width: 260px; padding: 4px 8px; pointer-events: none; visibility: hidden;
		background: var(--tr-on-surface); color: var(--tr-surface); border-radius: var(--tr-radius-sm);
		font: 500 var(--tr-text-sm) / 1.35 var(--tr-font-sans); box-shadow: var(--tr-elevation-2);
	}
	.tip[data-ready='true'] { visibility: visible; animation: fade var(--tr-dur-fast) var(--tr-ease); }
	@keyframes fade { from { opacity: 0; } }
</style>
