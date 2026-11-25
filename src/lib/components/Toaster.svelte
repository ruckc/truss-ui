<script module lang="ts">
	export type ToasterLabels = {
		/** Accessible name of the region that holds the toasts. */
		notifications: string;
		/** Accessible name of a toast's dismiss button. */
		dismiss: string;
		/** Text of the action `toasts.undoable` adds. Read from `configureLabels` only: the helper that creates the toast has no component context. */
		undo: string;
	};
	const DEFAULTS: ToasterLabels = { notifications: 'Notifications', dismiss: 'Dismiss', undo: TOAST_DEFAULTS.undo };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { fly } from 'svelte/transition';
	import { toasts, TOAST_DEFAULTS } from '../toast.svelte.js';
	import Icon from '../icons/Icon.svelte';
	import Button from './Button.svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	/** Any attribute (`data-testid`, `id`, ...) is forwarded to the region root. */
	let { class: klass, labels, ...rest }: HTMLAttributes<HTMLElement> & {
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ToasterLabels>;
	} = $props();
	const L = useLabels('Toaster', DEFAULTS, () => labels);

	const glyph = { primary: 'info', success: 'success', warning: 'warning', danger: 'error' } as const;

	// Svelte transitions are driven from script, so the stylesheet's prefers-reduced-motion rule does not reach them:
	// ask the media query when a toast enters or leaves (transitions only ever run in the browser).
	const slide = () => ({ y: 16, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160 });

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
</script>

<div role="region" aria-label={L.notifications} {...rest} class={['tr-toaster', klass]}>
	{#each toasts.items as t (t.id)}
		<div
			class="toast"
			data-intent={t.intent}
			role={t.intent === 'danger' ? 'alert' : 'status'}
			aria-busy={t.busy || undefined}
			transition:fly={slide()}
			onpointerenter={() => enter(t.id)}
			onpointerleave={(e) => leave(e, t.id)}
			onfocusin={() => enter(t.id)}
			onfocusout={(e) => focusOut(e, t.id)}
		>
			<span class="glyph">{#if t.busy}<span class="spinner" aria-hidden="true"></span>{:else}<Icon name={glyph[t.intent]} size={20} />{/if}</span>
			<span class="msg">{t.message}</span>
			{#if t.action}
				<Button variant="minimal" intent="primary" size="sm" disabled={t.busy} onclick={() => toasts.runAction(t.id)}>{t.action.label}</Button>
			{/if}
			<Button variant="minimal" intent="neutral" size="sm" icon="cross" aria-label={L.dismiss} onclick={() => toasts.dismiss(t.id)} />
		</div>
	{/each}
</div>

<style>
	/* Clears BottomNav (--tr-bottomnav-h already includes the safe area while the bar shows; otherwise the safe area is added) and, while an overlay
	   publishes the visual viewport (#188), sits above the on-screen keyboard. Fixed boxes lay out against the large viewport, hence 100lvh. */
	.tr-toaster {
		--_nav: max(var(--tr-bottomnav-h, 0px), env(safe-area-inset-bottom, 0px));
		--_kb: calc(100lvh - var(--tr-vv-top, 0px) - var(--tr-vvh, 100lvh));
		--_b: calc(max(var(--_nav), var(--_kb)) + 16px);
		position: fixed; z-index: 100; bottom: var(--_b); left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; gap: 8px; align-items: center; pointer-events: none; width: max-content; max-width: calc(100vw - 32px); }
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
	.spinner { width: 16px; height: 16px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: tr-toast-spin 0.7s linear infinite; }
	@keyframes tr-toast-spin { to { transform: rotate(360deg); } }
	@media (prefers-reduced-motion: reduce) { .spinner { animation-duration: 2s; } }
	.msg { padding-right: 4px; font-weight: 500; }
</style>
