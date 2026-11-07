<script lang="ts">
	import { fly } from 'svelte/transition';
	import { toasts, type Toast } from '../toast.svelte.js';
	import Icon from '../icons/Icon.svelte';
	import Button from './Button.svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	/** Any attribute (`data-testid`, `id`, ...) is forwarded to the region root. */
	let { class: klass, ...rest }: HTMLAttributes<HTMLElement> = $props();

	const glyph = { primary: 'info', success: 'success', warning: 'warning', danger: 'error' } as const;

	// The timer pauses while the pointer is over a toast or focus is inside it, and resumes once both have left.
	function enter(id: number) {
		toasts.pause(id);
	}
	function leave(e: { currentTarget: EventTarget | null }, id: number) {
		const el = e.currentTarget as HTMLElement;
		if (!el.contains(document.activeElement)) toasts.resume(id);
	}
	function focusOut(e: FocusEvent, id: number) {
		const el = e.currentTarget as HTMLElement;
		const next = e.relatedTarget as Node | null;
		if (next && el.contains(next)) return;
		if (!el.matches(':hover')) toasts.resume(id);
	}
	function act(t: Toast) {
		t.action?.run();
		toasts.dismiss(t.id);
	}
</script>

<div role="region" aria-label="Notifications" {...rest} class={['tr-toaster', klass]}>
	{#each toasts.items as t (t.id)}
		<div
			class="toast"
			data-intent={t.intent}
			role={t.intent === 'danger' ? 'alert' : 'status'}
			transition:fly={{ y: 16, duration: 160 }}
			onpointerenter={() => enter(t.id)}
			onpointerleave={(e) => leave(e, t.id)}
			onfocusin={() => enter(t.id)}
			onfocusout={(e) => focusOut(e, t.id)}
		>
			<span class="glyph"><Icon name={glyph[t.intent]} size={20} /></span>
			<span class="msg">{t.message}</span>
			{#if t.action}
				<Button variant="minimal" intent="primary" size="sm" onclick={() => act(t)}>{t.action.label}</Button>
			{/if}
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
