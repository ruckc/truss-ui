<script lang="ts">
	import { fly } from 'svelte/transition';
	import { toasts } from '../toast.svelte.js';
	import Icon from '../icons/Icon.svelte';
	import Button from './Button.svelte';

	const glyph = { primary: 'info', success: 'success', warning: 'warning', danger: 'error' } as const;
</script>

<div class="tr-toaster" role="region" aria-label="Notifications">
	{#each toasts.items as t (t.id)}
		<div class="toast" data-intent={t.intent} role={t.intent === 'danger' ? 'alert' : 'status'} transition:fly={{ y: 16, duration: 160 }}>
			<span class="glyph"><Icon name={glyph[t.intent]} size={20} /></span>
			<span class="msg">{t.message}</span>
			<Button variant="minimal" intent="neutral" size="sm" icon="cross" aria-label="Dismiss" onclick={() => toasts.dismiss(t.id)} />
		</div>
	{/each}
</div>

<style>
	.tr-toaster { position: fixed; z-index: 100; bottom: 16px; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; gap: 8px; align-items: center; pointer-events: none; width: max-content; max-width: calc(100vw - 32px); }
	.toast {
		--c: var(--tr-primary);
		pointer-events: auto; display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 4px 4px 4px 6px;
		background: var(--tr-surface-container-highest); color: var(--tr-on-surface);
		border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-pill);
		box-shadow: var(--tr-elevation-3);
	}
	.toast[data-intent='success'] { --c: var(--tr-success); }
	.toast[data-intent='warning'] { --c: var(--tr-warning); }
	.toast[data-intent='danger'] { --c: var(--tr-danger); }
	/* Bold intent indicator: solid intent disc inside the pill */
	.glyph { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--c); color: var(--tr-surface); }
	.msg { padding-right: 4px; font-weight: 500; }
</style>
