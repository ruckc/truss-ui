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
	import { DEV } from 'esm-env';

	let {
		anchor = 'top-left',
		stack = false,
		autohide = false,
		edge = 96,
		toggle = 'touch',
		open = $bindable(true),
		position = 'absolute',
		padding,
		shape = 'card',
		surface = 'default',
		minWidth,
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
		/** Body padding: `md` is 12px, `sm` 4px, `none` lets the content (a bare toolbar, a list) reach the panel edge. The header keeps its own spacing. Default: `md`, or `sm` for `shape="pill"`. */
		padding?: 'none' | 'sm' | 'md';
		/**
		 * `pill` is a compact floating control (like a map's zoom buttons): fully rounded, hugging its content (`minWidth` defaults to `0`), `sm` padding so a 32px icon
		 * button sits in an even 4px ring, the content in a centred row that wraps when the parent is too narrow, and no header. Name it with `label` (a `title` is used
		 * as the name too); `actions` is not shown (a dev warning says so). A pill with neither is not a named region (it renders no landmark) and warns in dev.
		 * The content is not clipped, so a focus ring inside shows in full, and the height is not capped: the pill is as tall as its content. The tuck button (`toggle`) works as for a card.
		 */
		shape?: 'card' | 'pill';
		/**
		 * How the surface is painted. `default` is the translucent, blurred (or opaque) background with a 1px outline border and the elevation shadow. `bare` paints
		 * no background, blur, border or box-shadow: a soft drop shadow (`filter`, from the `--tr-fp-bare-shadow` theme hook) follows the shape the content paints.
		 * With `shape="pill"` and `padding="none"` the pill is the size of its child (32 by 32 around a 32px Avatar; an Avatar MenuButton's trigger adds its 2px
		 * padding) and the shadow starts at the avatar's own round edge, with no ring. The child gives the focus ring and hover, and nothing is clipped; `stack`
		 * measures the real height, the tuck button works as usual, and a MenuButton's menu (top layer) is positioned as anywhere else. Meant for a pill around a
		 * control that draws its own surface. A card may use it, but every glyph of text content gets the shadow too and a header would sit on whatever is beneath,
		 * so a `title` or `actions` warns in dev. In forced colors, where shadows are not drawn, the filter is dropped and a transparent 1px outline is painted in a
		 * system colour, so the control keeps a boundary.
		 */
		surface?: 'default' | 'bare';
		/** Any CSS length for the panel's minimum width (sets `--tr-fp-min-w`). Default `12rem`, or `0` for `shape="pill"`; `"0"` makes a card hug its content too. */
		minWidth?: string;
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
	const pill = $derived(shape === 'pill');
	const bare = $derived(surface === 'bare');
	const pad = $derived(padding ?? (pill ? 'sm' : 'md'));
	// a pill's 0 is set on the element, so a --tr-fp-min-w inherited from an ancestor (a theme for the cards) does not widen it
	const minW = $derived(minWidth ?? (pill ? '0' : undefined));
	// a pill has no header, so only a title or label names its region; without either it is a plain section, not a region called "Panel"
	const regionName = $derived(pill ? (title ?? label) : title ? undefined : name);

	$effect(() => {
		if (!DEV || !pill) return;
		if (actions) console.warn('[truss] <FloatingPanel shape="pill"> has no header, so `actions` is not shown: put the controls in its content.');
		if (title == null && label == null) console.warn('[truss] <FloatingPanel shape="pill"> needs a `label`: without one it is not a named region.');
	});
	$effect(() => {
		if (!DEV || !bare || pill) return;
		if (title != null || actions) console.warn('[truss] <FloatingPanel surface="bare"> has no background, so its header (`title`, `actions`) sits on whatever is beneath: name it with `label`, or keep the default surface.');
	});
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
	bind:this={root} class={cls} data-anchor={anchor} data-position={position} data-hidden={hidden} data-open={open} data-toggle={toggle} data-shape={pill ? 'pill' : undefined} data-surface={bare ? 'bare' : undefined}
 {@attach cssvars(() => ({ '--fp-offset': `${offset}px` }))} {@attach cssvars(() => ({ '--tr-fp-max-h': maxHeight, '--tr-fp-min-w': minW }))} onpointerdown={(e) => (dragging = e.button === 0)} onfocusin={() => (focused = true)}
	onfocusout={(e) => (focused = e.currentTarget.contains(e.relatedTarget as Node | null))} {...rest}
>
	{#if toggle !== 'never'}
		<button type="button" class="tog" aria-expanded={open} aria-controls="{id}-s" aria-label={togLabel} onclick={() => (open = !open)}>
			<Icon name="chevron-down" />
		</button>
	{/if}
	<section class="surface" id="{id}-s" hidden={!open} aria-label={regionName} aria-labelledby={title && !pill ? `${id}-t` : undefined}>
		{#if title && !pill}
			<header><span class="t" id="{id}-t">{title}</span>{#if actions}<div class="act">{@render actions()}</div>{/if}</header>
		{/if}
		<div class="body" data-padding={pad} {@attach scrollFocus()}>{@render children()}</div>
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
	.surface { min-width: var(--tr-fp-min-w, 12rem); max-width: 100%; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); overflow: hidden; display: flex; flex-direction: column; min-height: 0; }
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
	/* pill: a stadium (a circle around one square control) that hugs its content; nothing is clipped, so an inner focus ring shows whole */
	/* no height cap: a pill is as tall as its (wrapped) content, so the stack measures what is drawn */
	.fp[data-shape='pill'] { max-height: none; }
	.fp[data-shape='pill'] .surface { min-width: var(--tr-fp-min-w, 0); border-radius: 9999px; overflow: visible; }
	.fp[data-shape='pill'] .body { display: flex; flex-wrap: wrap; align-items: center; justify-content: safe center; gap: 4px; overflow: visible; }
	/* bare: no background, blur, border or box-shadow, so the surface is exactly its content's size; nothing is clipped, so the child's own focus ring and
	   hover show whole. The shadow is a drop-shadow filter that follows what the content paints (an Avatar's circle, not the trigger's padded box), read from
	   --tr-fp-bare-shadow rather than an elevation token, whose theme rings and inset highlights would draw on the canvas. Top-layer popovers (a MenuButton's
	   menu) are not held by the containing block the filter creates. */
	.fp[data-surface='bare'] .surface { background: none; -webkit-backdrop-filter: none; backdrop-filter: none; border: 0; box-shadow: none; overflow: visible; filter: var(--tr-fp-bare-shadow, drop-shadow(0 1px 2px rgb(var(--tr-shadow-color) / 0.3)) drop-shadow(0 2px 6px rgb(var(--tr-shadow-color) / 0.15))); }
	/* forced colors: no shadow; a transparent outline is painted in a system colour there, so the control keeps a boundary (no layout change) */
	@media (forced-colors: active) { .fp[data-surface='bare'] .surface { filter: none; outline: 1px solid transparent; } }
	/* a flex column aligns its cross axis by the computed direction: physical auto margins keep the tuck button and the surface on the anchor's edge in RTL too */
	.fp[data-anchor$='left'] > * { margin-right: auto; }
	.fp[data-anchor$='right'] > * { margin-left: auto; }
	.tog { display: none; align-items: center; justify-content: center; width: 36px; height: 36px; padding: 0; border: 1px solid var(--tr-outline-variant); border-radius: 50%; background: var(--tr-surface-container-low); color: var(--tr-on-surface); cursor: pointer; box-shadow: var(--tr-elevation-1); }
	.fp[data-toggle='always'] .tog { display: inline-flex; }
	@media (pointer: coarse) { .fp[data-toggle='touch'] .tog { display: inline-flex; } }
	.tog:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.tog :global(svg) { transition: transform var(--tr-dur-move) var(--tr-ease); }
	.fp[data-anchor^='top'][data-open='true'] .tog :global(svg), .fp[data-anchor^='bottom'][data-open='false'] .tog :global(svg) { transform: rotate(180deg); }
</style>
