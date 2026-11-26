<script lang="ts" module>
	export type FloatingPanelLabels = {
		/** The panel's name when it has neither `title` nor `label`. */
		panel: string;
		/** Accessible name of the tuck button while the panel is open, from the panel's name ("Hide Layers"). */
		hide: (name: string) => string;
		/** Accessible name of the tuck button while the panel is tucked away ("Show Layers"). */
		show: (name: string) => string;
	};
	const DEFAULTS: FloatingPanelLabels = { panel: 'Panel', hide: (n) => `Hide ${n}`, show: (n) => `Show ${n}` };
	type Entry = { el: HTMLElement; set: (n: number) => void };
	const groups = new Map<string, Set<Entry>>();
	const GAP = 8;
	/** Give each stacked panel at an anchor the summed height of those before it (in document order). */
	function layout(key: string) {
		let off = 0;
		const all = [...groups.get(key)!].sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_PRECEDING) - 1);
		for (const e of all) {
			e.set(off);
			off += e.el.offsetHeight + GAP;
		}
	}
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { setPageNav } from '../page-nav.js';
	setPageNav(null); // a Page inside does not inherit the layout's nav line
	import { cssvars } from '../cssvars.js';
	import { scrollFocus } from '../scrollfocus.js';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import { isInside } from '../popover.js';

	let {
		anchor = 'top-left',
		stack = false,
		autohide = false,
		edge = 96,
		toggle = 'touch',
		open = $bindable(true),
		position = 'absolute',
		padding = 'md',
		maxHeight,
		closeOnOutside = false,
		onclose,
		title,
		label,
		labels,
		actions,
		children,
		class: klass = '',
		...rest
	}: {
		anchor?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
		/** Stack with other `stack` panels at the same anchor, offset by their measured heights. */
		stack?: boolean;
		/** Fade while the pointer is in the central region of the parent; stays visible on hover, during a drag that started inside and while focus is within. */
		autohide?: boolean;
		/** Width in px of the border zone (inside the parent's edges) that shows panels again. */
		edge?: number;
		/** The tuck/show button: `touch` shows it on touch devices only. */
		toggle?: 'touch' | 'always' | 'never';
		/** `false` tucks the panel away, leaving only the toggle button. */
		open?: boolean;
		/** `absolute` fills the nearest positioned ancestor; `fixed` the viewport. */
		position?: 'absolute' | 'fixed';
		/** Body padding: `md` is 12px, `sm` 4px, `none` lets the content (a bare toolbar, a list) reach the panel edge. The header keeps its own spacing. */
		padding?: 'none' | 'sm' | 'md';
		/**
		 * Any CSS length that caps the panel's height (sets `--tr-fp-max-h`). Default: the space left in the positioned parent below the panel's anchor offset and the panels stacked before it.
		 * The header stays visible and only the body scrolls. Recomputed whenever the parent or the stack resizes.
		 */
		maxHeight?: string;
		/** A pointerdown outside the panel closes it (`open` becomes `false`, `onclose` is called), except inside a floating surface (`data-tr-popover`) whose owner chain leads back into the panel: a Select, Menu or picker opened from it. */
		closeOnOutside?: boolean;
		/** Called after `closeOnOutside` closed the panel. */
		onclose?: () => void;
		title?: string;
		/** Accessible name when there is no `title`. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<FloatingPanelLabels>;
		/** Right-aligned header controls (needs a `title`). */
		actions?: Snippet;
		children: Snippet;
		class?: string;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'title'> = $props();

	const L = useLabels('FloatingPanel', DEFAULTS, () => labels);
	const id = $props.id();
	let root = $state<HTMLElement>();
	let offset = $state(0);
	let central = $state(false);
	let over = $state(false);
	let dragging = $state(false);
	let focused = $state(false);
	const hidden = $derived(autohide && open && central && !over && !dragging && !focused);
	const name = $derived(title ?? label ?? L.panel);
	const cls = $derived(`fp ${klass}`);
	const togLabel = $derived((open ? L.hide : L.show)(name));

	$effect(() => {
		if (!stack || !root) return;
		const el = root;
		const key = `${anchor}|${position}`;
		const entry: Entry = { el, set: (n) => (offset = n) };
		let set = groups.get(key);
		if (!set) groups.set(key, (set = new Set()));
		set.add(entry);
		const ro = new ResizeObserver(() => layout(key));
		ro.observe(el);
		layout(key);
		return () => {
			ro.disconnect();
			set.delete(entry);
			offset = 0;
			layout(key);
		};
	});

	$effect(() => {
		if (!closeOnOutside || !open || !root) return;
		const el = root;
		const down = (e: PointerEvent) => {
			if (isInside(e.target, el)) return;
			open = false;
			onclose?.();
		};
		window.addEventListener('pointerdown', down);
		return () => window.removeEventListener('pointerdown', down);
	});

	$effect(() => {
		if (!autohide || !root) return;
		const el = root;
		const area = el.parentElement!;
		const onmove = (e: PointerEvent) => {
			if (e.pointerType === 'touch') return;
			const a = area.getBoundingClientRect();
			const r = el.getBoundingClientRect();
			central = e.clientX > a.left + edge && e.clientX < a.right - edge && e.clientY > a.top + edge && e.clientY < a.bottom - edge;
			over = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
		};
		const onleave = () => (central = over = false);
		const onup = () => (dragging = false);
		area.addEventListener('pointermove', onmove);
		area.addEventListener('pointerleave', onleave);
		window.addEventListener('pointerup', onup);
		window.addEventListener('pointercancel', onup);
		return () => {
			area.removeEventListener('pointermove', onmove);
			area.removeEventListener('pointerleave', onleave);
			window.removeEventListener('pointerup', onup);
			window.removeEventListener('pointercancel', onup);
			central = over = dragging = false;
		};
	});
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={root} class={cls} data-anchor={anchor} data-position={position} data-hidden={hidden} data-open={open} data-toggle={toggle}
 {@attach cssvars(() => ({ '--fp-offset': `${offset}px` }))} {@attach cssvars(() => ({ '--tr-fp-max-h': maxHeight }))} onpointerdown={(e) => (dragging = e.button === 0)} onfocusin={() => (focused = true)}
	onfocusout={(e) => (focused = e.currentTarget.contains(e.relatedTarget as Node | null))} {...rest}
>
	{#if toggle !== 'never'}
		<button type="button" class="tog" aria-expanded={open} aria-controls="{id}-s" aria-label={togLabel} onclick={() => (open = !open)}>
			<Icon name="chevron-down" />
		</button>
	{/if}
	<section class="surface" id="{id}-s" hidden={!open} aria-label={title ? undefined : name} aria-labelledby={title ? `${id}-t` : undefined}>
		{#if title}
			<header><span class="t" id="{id}-t">{title}</span>{#if actions}<div class="act">{@render actions()}</div>{/if}</header>
		{/if}
		<div class="body" data-padding={padding} {@attach scrollFocus()}>{@render children()}</div>
	</section>
</div>

<style>
	.fp { position: absolute; z-index: var(--tr-z-floating, 5); display: flex; flex-direction: column; gap: 4px; max-width: calc(100% - 24px); max-height: var(--tr-fp-max-h, calc(100% - 24px - var(--fp-offset, 0px))); transition: opacity var(--tr-dur) var(--tr-ease); }
	.fp[data-position='fixed'] { position: fixed; }
	.fp[data-anchor^='top'] { top: calc(12px + var(--fp-offset, 0px)); }
	.fp[data-anchor^='bottom'] { bottom: calc(12px + var(--fp-offset, 0px)); flex-direction: column-reverse; }
	.fp[data-anchor$='left'] { left: 12px; align-items: flex-start; }
	.fp[data-anchor$='right'] { right: 12px; align-items: flex-end; }
	.fp[data-hidden='true'] { opacity: 0; pointer-events: none; }
	.surface { min-width: 12rem; max-width: 100%; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); overflow: hidden; display: flex; flex-direction: column; min-height: 0; }
	.surface[hidden] { display: none; }
	/* Without backdrop-filter the surface stays opaque so content beneath cannot hurt legibility. */
	@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
		.surface { background: color-mix(in srgb, var(--tr-surface-container-low) 72%, transparent); -webkit-backdrop-filter: saturate(1.4) blur(12px); backdrop-filter: saturate(1.4) blur(12px); }
	}
	@media (prefers-reduced-transparency: reduce) {
		.surface { background: var(--tr-surface-container-low); -webkit-backdrop-filter: none; backdrop-filter: none; }
	}
	header { flex: none; display: flex; align-items: center; gap: 8px; min-height: calc(var(--tr-control-h) + 8px); padding: 0 8px 0 12px; border-bottom: 1px solid var(--tr-outline-variant); }
	.t { font-weight: 700; }
	.act { display: flex; gap: 4px; margin-left: auto; }
	.body:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	.body { padding: 12px; flex: 1 1 auto; min-height: 0; overflow-y: auto; }
	.body[data-padding='sm'] { padding: 4px; }
	.body[data-padding='none'] { padding: 0; }
	.tog { display: none; align-items: center; justify-content: center; width: 36px; height: 36px; padding: 0; border: 1px solid var(--tr-outline-variant); border-radius: 50%; background: var(--tr-surface-container-low); color: var(--tr-on-surface); cursor: pointer; box-shadow: var(--tr-elevation-1); }
	.fp[data-toggle='always'] .tog { display: inline-flex; }
	@media (pointer: coarse) { .fp[data-toggle='touch'] .tog { display: inline-flex; } }
	.tog:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.tog :global(svg) { transition: transform var(--tr-dur) var(--tr-ease); }
	.fp[data-anchor^='top'][data-open='true'] .tog :global(svg), .fp[data-anchor^='bottom'][data-open='false'] .tog :global(svg) { transform: rotate(180deg); }
	@media (prefers-reduced-motion: reduce) { .fp, .tog :global(svg) { transition: none; } }
</style>
