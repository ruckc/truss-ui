<script module lang="ts">
	export type ToasterLabels = {
		/** Accessible name of the region that holds the toasts. */
		notifications: string;
		/** Accessible name of a toast's dismiss button. */
		dismiss: string;
		/** Text of the action `toasts.undoable` adds. Read from `configureLabels` only: the helper that creates the toast has no component context. */
		undo: string;
		/** Spoken after a toast's text when it has an action, e.g. "Undo available". Receives the action's label. */
		actionAvailable: (action: string) => string;
	};
	const DEFAULTS: ToasterLabels = { notifications: 'Notifications', dismiss: 'Dismiss', undo: TOAST_DEFAULTS.undo, actionAvailable: (action) => `${action} available` };
	// Several Toasters can be mounted (the store is global): only the first one announces, and a toast is announced once.
	const mounted: symbol[] = [];
	const announced = new Set<number>();
</script>

<script lang="ts">
	import { onMount } from 'svelte';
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

	// Two live regions are mounted empty (also on the server), so they are registered before the first toast: a region that is inserted
	// together with its text is skipped by several screen readers. Danger toasts go to the assertive one, everything else to the polite one.
	let polite = $state('');
	let assertive = $state('');
	// index 0 is the polite region, 1 the assertive one
	const pending: string[][] = [[], []];
	let flushing = false;
	function flush() {
		flushing = false;
		for (const kind of [0, 1]) {
			if (!pending[kind].length) continue;
			const text = pending[kind].join('. ');
			pending[kind] = [];
			const set = (v: string) => (kind ? (assertive = v) : (polite = v));
			if ((kind ? assertive : polite) === text) {
				set(''); // the same text again: clear first, so it counts as a change and is read again
				requestAnimationFrame(() => set(text));
			} else set(text);
		}
	}
	function say(kind: number, text: string) {
		pending[kind].push(text);
		if (flushing) return;
		flushing = true;
		requestAnimationFrame(flush);
	}
	const me = Symbol();
	onMount(() => {
		mounted.push(me);
		return () => void mounted.splice(mounted.indexOf(me), 1);
	});
	$effect(() => {
		const items = toasts.items;
		const ids = new Set(items.map((t) => t.id));
		for (const id of announced) if (!ids.has(id)) announced.delete(id);
		if (mounted[0] !== me) return;
		for (const t of items) {
			if (announced.has(t.id)) continue;
			announced.add(t.id);
			say(t.intent === 'danger' ? 1 : 0, t.action ? `${t.message}. ${L.actionAvailable(t.action.label)}` : t.message);
		}
	});

	const glyph = { primary: 'info', success: 'success', warning: 'warning', danger: 'error' } as const;

	// A toast enters with a CSS animation (so a theme can time it: --tr-toast-enter-*) and leaves with a Svelte transition, which runs
	// from script, so the stylesheet cannot shrink its travel: read the motion token (0 under reduced motion, or whatever the app set)
	// when it leaves. The opacity fade always keeps its duration.
	const slide = (node: Element) => fly(node, { y: 16 * Number(getComputedStyle(node).getPropertyValue('--tr-motion-distance')), duration: 160 });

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
	<div class="tr-visually-hidden" role="status" aria-live="polite" aria-atomic="true" data-toast-live="polite">{polite}</div>
	<div class="tr-visually-hidden" role="alert" aria-live="assertive" aria-atomic="true" data-toast-live="assertive">{assertive}</div>
	{#each toasts.items as t (t.id)}
		<!-- svelte-ignore a11y_no_static_element_interactions (pointer and focus only pause the timer; the buttons stay the keyboard path) -->
		<div
			class="toast"
			data-intent={t.intent}
			aria-busy={t.busy || undefined}
			out:slide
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
		--c: var(--tr-primary); --_on: var(--tr-on-primary);
		pointer-events: auto; display: flex; align-items: center; gap: 10px; min-height: var(--tr-toast-h); padding: 4px 4px 4px 6px;
		background: var(--tr-toast-bg, var(--tr-surface-container-highest)); color: var(--tr-on-surface);
		border: 1px solid var(--tr-toast-border-color, var(--tr-outline-variant)); border-radius: var(--tr-radius-toast, var(--tr-radius-pill));
		box-shadow: var(--tr-elevation-3);
		/* a theme can draw the toast inverse (#294): every light-dark() colour inside, the buttons, glyph and focus ring too, resolves to
		   the other scheme; unset it inherits the page's */
		color-scheme: var(--tr-toast-color-scheme, inherit);
		/* the entrance: classic is a 160ms ease-out rise of 16px with a fade (the travel scales with --tr-motion-distance) */
		animation: tr-toast-in var(--tr-toast-enter-dur, 160ms) var(--tr-toast-enter-ease, cubic-bezier(0.33, 1, 0.68, 1));
	}
	/* forced colours paint the system palette; the toast keeps the page's scheme so its system colours match the page */
	@media (forced-colors: active) { .toast { color-scheme: inherit; } }
	/* reduced motion keeps only the classic fade, whatever duration and spring a theme gave the entrance */
	@media (prefers-reduced-motion: reduce) { .toast { animation-duration: 160ms; animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); } }
	@keyframes tr-toast-in { from { opacity: 0; transform: translateY(calc(var(--tr-toast-enter-y, 16px) * var(--tr-motion-distance))) scale(calc(1 - var(--tr-toast-enter-scale, 0) * var(--tr-motion-distance))); } }
	.toast[data-intent='success'] { --c: var(--tr-success); --_on: var(--tr-on-success); }
	.toast[data-intent='warning'] { --c: var(--tr-warning); --_on: var(--tr-on-warning); }
	.toast[data-intent='danger'] { --c: var(--tr-danger); --_on: var(--tr-on-danger); }
	/* Bold intent indicator: solid intent disc inside the pill */
	.glyph { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--c); color: var(--_on); }
	.spinner { width: 16px; height: 16px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: tr-toast-spin calc(0.7s * var(--tr-spin-factor)) linear infinite; }
	@keyframes tr-toast-spin { to { transform: rotate(360deg); } }
	.msg { padding-right: 4px; font-weight: 500; }
</style>
