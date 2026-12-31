<script lang="ts">
	import GeneratedStyle from './GeneratedStyle.svelte';
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import type { SharedHandlers, WithoutHandlers } from '../element-events.js';
	import Icon from '../icons/Icon.svelte';
	import { attachTip } from '../tip.js';
	import { ariaKeyShortcuts } from '../keys.js';
	import { narrowBreakpoint } from '../breakpoints.js';
	import type { Intent, IconSource } from '../types.js';

	type Common = SharedHandlers<HTMLButtonElement & HTMLAnchorElement> & {
		/**
		 * `fab` is a floating action button: round, lifted with the elevation tokens, icon-only (it needs an `icon` and an `aria-label`; children are not rendered)
		 * and sized by `size` like any button. It does not position itself: place it with your own CSS (`position: absolute; right: 16px; bottom: 16px` inside a
		 * positioned container, or `position: fixed` for the viewport).
		 */
		variant?: 'filled' | 'tonal' | 'outlined' | 'minimal' | 'fab';
		intent?: Intent;
		size?: 'sm' | 'md' | 'lg';
		/** A built-in glyph name, a `{ path, viewBox? }` definition or a snippet. */
		icon?: IconSource;
		rightIcon?: IconSource;
		/** Shows a spinner in place of the icon and blocks the button (and sets `aria-busy`). It is natively disabled, so it loses focus, unless `focusableWhenDisabled` is set: then it is soft disabled (`aria-disabled`) and keeps focus while it works; a link button then stays a link without `href`. */
		loading?: boolean;
		/** A key combination (`mod+s`) shown in a hover/focus tooltip beside the label, never inline, and exposed as `aria-keyshortcuts`. Display only: bind the key with `registerCommand` or `hotkeys`. */
		shortcut?: string;
		/**
		 * A hover/focus tooltip. A string shows that text; an icon-only button (`icon`, no children) shows its accessible name (`aria-label`) automatically,
		 * and `false` turns that automatic tooltip off (a `shortcut` tooltip still shows). A tooltip that repeats the accessible name is not read twice by
		 * screen readers; one that adds text becomes the button's `aria-describedby`. Setting `title` yourself also stops the automatic tooltip.
		 */
		tooltip?: string | false;
		/**
		 * Collapse to an icon-only button below this viewport width in px (`640` hides the label under 640px; `true` uses the app-wide narrow breakpoint, 640px unless `configureBreakpoints` changed it). The label stays in the DOM
		 * (visually hidden), `aria-label` and `title` are set from its text unless you pass your own, and it is plain CSS, so server
		 * rendering has no layout shift. Needs `icon` and a label; without them it is ignored.
		 */
		collapseLabelBelow?: number | true;
		/**
		 * A count overlaid on the button (a notification bell: `count={3}`), capped at `countMax` (`99+` by default), hidden below 1 (a fraction is floored first).
		 * On an icon-only button (and a `fab`) it sits on the icon's top inline-end corner, overlapping only that corner (about 6px each way), and a wide count (`12`, `99+`)
		 * grows toward the inline end, away from the icon; with a label, at the button's top inline-end corner. It is placed from the centre, so a touch target or density
		 * never moves it off the icon or out of a 48px bar. It never sticks out more than 6px over the top; past the inline end, at most 10px on an icon-only `md` or `lg`
		 * button and 6px at `sm` or with a label (so it stays clear of a neighbour's icon in a Toolbar), so on a small fine-pointer button a wide count is pushed back over
		 * the icon only as far as that limit needs, and never past the button's inline start (a 4-character `999+` on a `sm` button then sticks out further past the end).
		 * It mirrors in RTL. In forced colors it is drawn in system colours. (Visual changes: in #442 an icon-only badge stopped pinning its inline end 8px past the icon's,
		 * which covered the icon with a wide count; in #448 its inline-end limit went from 6px to 10px at `md` and `lg`, so at the default size a `12` sits on the icon's corner.) It is added to the accessible name (`Notifications, 3`, `Notifications, 99+`): with
		 * `aria-label` or `collapseLabelBelow` the name gets it appended, otherwise it is visually hidden text inside the button. `countDisplay="dot"` shows a dot instead.
		 */
		count?: number;
		/**
		 * The largest count shown as a number: a larger one shows `${countMax}+` (`countMax={9}` shows `9+`), on the badge and in the accessible name. Default 99.
		 * It is floored and kept between 1 and 999 (a fraction below 1, 0, a negative number or `NaN` act as 1; a larger value or `Infinity` as 999), so the badge text is at most
		 * 4 characters (`999+`). The count is floored before it is compared, so `count={9.5} countMax={9}` shows `9`.
		 */
		countMax?: number;
		/**
		 * How the `count` is shown. `number` (the default) is the numeric badge. `dot` is a small dot anchored to the same corner, for tight bars: no number is drawn, but
		 * the accessible name still carries the count, capped by `countMax` (`Notifications, 3`), and there is no dot when the count is below 1.
		 */
		countDisplay?: 'number' | 'dot';
		/**
		 * Why the button is disabled. With `disabled` it makes the button *soft disabled*: it gets `aria-disabled="true"` instead of the `disabled` attribute, so it stays focusable and hoverable and the
		 * reason shows as a hover/focus tooltip and is its accessible description (`aria-describedby`). Click, Enter, Space and form submission are blocked, and a link button (`href`) does not navigate.
		 * It is styled like a disabled button. Without `disabled` it does nothing; a `loading` button is natively disabled unless `focusableWhenDisabled` is set.
		 */
		disabledReason?: string;
		/** With `disabled` or `loading`, use the soft disabled mode (see `disabledReason`) without a reason: the button stays focusable and hoverable, for a `Tooltip` around it or your own description, or to keep focus on a button that starts loading. */
		focusableWhenDisabled?: boolean;
		children?: Snippet;
	};
	/**
	 * With `href` the button renders an `<a>` and accepts anchor attributes (`target`, `rel`, `download`, ...).
	 * A `disabled` or `loading` link falls back to a real `<button>` (no navigation is possible, and the
	 * disabled state is exposed natively); anchor-only attributes are not forwarded in that case.
	 */
	type AsAnchor = Common & WithoutHandlers<HTMLAnchorAttributes> & { href: string; disabled?: boolean; type?: undefined; pressed?: undefined; toggle?: undefined; onpressedchange?: undefined };
	type AsButton = Common & WithoutHandlers<HTMLButtonAttributes> & {
		/** Sets `aria-pressed` and a selected style on every variant and intent (a toolbar tool, a view toggle). Bindable. Buttons only: a link button (`href`) has no pressed state. */
		pressed?: boolean;
		/** Clicking flips `pressed` (and exposes `aria-pressed` even while it is unset). Without `toggle`, `pressed` is controlled by you. */
		toggle?: boolean;
		/** Called with the new state when a click toggles the button. Not called for programmatic changes to `pressed`. */
		onpressedchange?: (pressed: boolean) => void;
		href?: undefined; target?: never; rel?: never; download?: never; hreflang?: never };
	type Props = AsAnchor | AsButton;

	let {
		variant = 'filled',
		intent = 'primary',
		size = 'md',
		icon,
		rightIcon,
		loading = false,
		shortcut,
		tooltip,
		collapseLabelBelow,
		count,
		countMax,
		countDisplay = 'number',
		disabledReason,
		focusableWhenDisabled = false,
		href,
		type = 'button',
		disabled,
		pressed = $bindable(),
		toggle = false,
		onpressedchange,
		onclick,
		class: klass = '',
		children,
		...rest
	}: Props = $props();

	const uid = $props.id();
	let el = $state<HTMLElement>();
	/** Soft disabled: looks and acts disabled but keeps focus and pointer events (own `disabled` + a reason or `focusableWhenDisabled`, or an `aria-disabled` you set yourself, e.g. inside a `Tooltip`). */
	/** A loading button that keeps its focus (`focusableWhenDisabled`): soft disabled instead of natively disabled. */
	const softLoading = $derived(loading && focusableWhenDisabled);
	const soft = $derived((!!disabled && !loading && (!!disabledReason || focusableWhenDisabled)) || softLoading || String((rest as { 'aria-disabled'?: unknown })['aria-disabled']) === 'true');
	const reason = $derived(soft && disabledReason ? disabledReason : undefined);
	const reasonId = `${uid}-reason`;
	/** The reason as hidden text elsewhere in the page (not inside the button, so it is not part of the name, and not beside it, so `.tr-btn` stays a direct child of ButtonGroup). */
	$effect(() => {
		const text = reason;
		const node = el;
		if (!text || !node) return;
		const span = document.createElement('span');
		span.id = reasonId;
		span.className = 'tr-visually-hidden';
		span.textContent = text;
		(node.closest('dialog') ?? document.body).append(span);
		return () => span.remove();
	});
	const describedBy = $derived([(rest as { 'aria-describedby'?: string })['aria-describedby'], reason && reasonId].filter(Boolean).join(' ') || undefined);
	/** A soft disabled link has no `href` (no navigation, not even by middle-click), so it needs the link role and a tab stop itself. */
	const softLink = $derived(soft ? { role: 'link', tabindex: 0 } : {});
	/** The tooltip (the `tooltip` text, the accessible name of an icon-only button, or a `shortcut`) is mounted into <body> by `attachTip`, so `.tr-btn` stays a direct child of ButtonGroup and InputGroup. */
	const tipOn = $derived(reason ? true : typeof tooltip === 'string' ? !!tooltip : !!shortcut || (tooltip !== false && !!icon && !children && !rest.title));
	$effect(() => {
		const node = el;
		if (!tipOn || !node) return;
		const why = reason;
		return attachTip(node, { id: uid, text: () => (why ?? (typeof tooltip === 'string' ? tooltip : undefined)), shortcut, duplicatesName: !!why, keepEscape: !why && typeof tooltip !== 'string' && !shortcut });
	});

	const fab = $derived(variant === 'fab');
	/** A visible label with no other tooltip gets its full text as one while it is cut off by a narrow container (`tooltip={false}`, a `title` or an icon-only button opt out). */
	const cutTip = $derived(!tipOn && tooltip !== false && !!children && !fab && !rest.title);
	let labelEl = $state<HTMLElement>();
	$effect(() => {
		const node = el;
		if (!cutTip || !node) return;
		return attachTip(node, {
			id: uid,
			text: () => labelEl!.textContent!.trim(),
			duplicatesName: true,
			keepEscape: true,
			// the collapsed label is a 1px clip box (its own name is the button's title), not a cut one
			when: () => labelEl!.clientWidth > 1 && labelEl!.scrollWidth > labelEl!.clientWidth
		});
	});

	const collapse = $derived(icon && children && collapseLabelBelow ? Math.floor(collapseLabelBelow === true ? narrowBreakpoint() : collapseLabelBelow) : 0);
	/** The label text, read from the rendered children so `aria-label` and `title` can name the button once the label is hidden. */
	let labelText = $state<string>();
	$effect(() => {
		const node = el;
		if (!collapse || !node) return;
		const read = () => (labelText = node.querySelector('.label')?.textContent?.trim() || undefined);
		read();
		const mo = new MutationObserver(read);
		mo.observe(node, { subtree: true, childList: true, characterData: true });
		return () => mo.disconnect();
	});
	const collapseCss = $derived(
		`@media (max-width: ${collapse - 1}px) { .tr-btn[data-collapse=${uid}][data-collapse=${uid}] { padding: 0 !important; gap: 0; } .tr-btn[data-collapse=${uid}][data-collapse=${uid}] .label { position: absolute; top: 0; left: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } .tr-btn[data-collapse=${uid}][data-collapse=${uid}] .count { top: var(--_icon-top); inset-inline-start: var(--_icon-start); inset-inline-end: auto; } }`
	);
	const nameAttrs = $derived(collapse ? { 'aria-label': labelText, title: shortcut || typeof tooltip === 'string' ? undefined : labelText } : {});
	/** The cap, floored and kept between 1 and 999 (NaN acts as 1), so the badge text is at most 4 characters ("999+"): the widths the CSS knows, and still a badge, not a bar. */
	const cap = $derived(countMax === undefined ? 99 : Math.min(999, Math.max(1, Math.floor(countMax) || 1)));
	// floored first, so a fraction below 1 (0.5) is hidden like 0, as the count doc promises, instead of showing a "0" badge
	// and compared with the cap after flooring, so 9.5 under countMax 9 is "9", not "9+"
	const countN = $derived(count === undefined ? 0 : Math.floor(count));
	const countText = $derived(countN >= 1 ? (countN > cap ? `${cap}+` : String(countN)) : undefined);
	/** The name the count is appended to: an explicit `aria-label`, or the collapsed label. Without one, the count is hidden text in the content. */
	const nameBase = $derived((rest as { 'aria-label'?: string })['aria-label'] ?? (collapse ? labelText : undefined));
	const countAttrs = $derived(countText && nameBase ? { 'aria-label': `${nameBase}, ${countText}` } : {});
	const iconPx = $derived(size === 'lg' ? 20 : 16) as 16 | 20;
	const asLink = $derived(!!href && (!disabled || soft) && (!loading || softLoading));
	/** Attributes that only make sense on an anchor are dropped when a disabled/loading link becomes a button. */
	const anchorOnly = ['target', 'rel', 'download', 'hreflang', 'ping', 'referrerpolicy', 'media'];
	const buttonRest = $derived(href ? Object.fromEntries(Object.entries(rest).filter(([k]) => !anchorOnly.includes(k))) : rest) as HTMLButtonAttributes;
	const anchorRest = $derived(rest as HTMLAnchorAttributes);
	/** `target="_blank"` without an explicit `rel` gets `noopener noreferrer`. */
	const rel = $derived(anchorRest.rel ?? (anchorRest.target === '_blank' ? 'noopener noreferrer' : undefined));
	/** Built here, not in the template: `tr-btn {klass}` would add an unreachable `?? ''` branch (klass defaults to ''). */
	const ariaPressed = $derived(toggle || pressed !== undefined ? !!pressed : undefined);
	/** A soft disabled button swallows the click (activation by Enter and Space and implicit form submission arrive as clicks too), so nothing runs and a link does not navigate. */
	const block = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); };
	const click = (e: MouseEvent & { currentTarget: HTMLButtonElement }) => {
		if (soft) return block(e);
		(onclick as ((e: MouseEvent) => void) | undefined)?.(e);
		if (!toggle || e.defaultPrevented) return;
		pressed = !pressed;
		onpressedchange?.(pressed);
	};
	$effect(() => {
		if (fab && (!icon || !(rest as { 'aria-label'?: string })['aria-label'])) console.warn('[truss] <Button variant="fab"> is icon-only: it needs an `icon` and an `aria-label`.');
	});
	const btnClass = $derived('tr-btn ' + (klass || ''));
</script>

<svelte:head>
	{#if collapse}
		<GeneratedStyle css={collapseCss} />
	{/if}
</svelte:head>

{#snippet content()}
	{#if loading}<span class="spinner" aria-hidden="true"></span>{:else if icon}<Icon name={icon} size={iconPx} />{/if}
	{#if children && !fab}<span class="label" bind:this={labelEl}>{@render children()}</span>{/if}
	{#if rightIcon}<Icon name={rightIcon} size={iconPx} />{/if}
	{#if countText}{#if countDisplay === 'dot'}<span class="count" data-dot="" aria-hidden="true"></span>{:else}<span class="count" data-digits={countText.length} aria-hidden="true">{countText}</span>{/if}{#if !nameBase}<span class="tr-visually-hidden">, {countText}</span>{/if}{/if}
{/snippet}

{#if asLink}
	<a bind:this={el} class={btnClass} data-variant={variant} data-intent={intent} data-size={size} data-icon-only={!children || fab} data-collapse={collapse ? uid : undefined} {...nameAttrs} aria-busy={loading || undefined} aria-keyshortcuts={shortcut ? ariaKeyShortcuts(shortcut) : undefined} {...anchorRest} {...countAttrs} aria-disabled={soft ? 'true' : undefined} aria-describedby={describedBy} {...softLink} onclick={soft ? block : (onclick as HTMLAnchorAttributes["onclick"])} href={soft ? undefined : href} {rel}>
		{@render content()}
	</a>
{:else}
	<button
		bind:this={el}
		class={btnClass}
		data-variant={variant}
		data-intent={intent}
		data-size={size}
		data-icon-only={!children || fab}
		data-collapse={collapse ? uid : undefined}
		{...nameAttrs}
		{type}
		disabled={(disabled && !soft) || (loading && !softLoading)}
		aria-busy={loading || undefined}
		aria-keyshortcuts={shortcut ? ariaKeyShortcuts(shortcut) : undefined}
		aria-pressed={ariaPressed}
		{...buttonRest}
		{...countAttrs}
		aria-disabled={soft ? 'true' : undefined}
		aria-describedby={describedBy}
		onclick={click}
	>
		{@render content()}
	</button>
{/if}

<style>
	.tr-btn {
		--c: var(--tr-primary);
		--ct: var(--tr-primary-text, var(--tr-primary));
		--on: var(--tr-on-primary);
		--cc: var(--tr-primary-container);
		--on-cc: var(--tr-on-primary-container);
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		height: var(--tr-control-h);
		min-width: var(--tr-control-h);
		max-width: 100%;
		padding: 0 12px;
		border: 1px solid transparent;
		border-radius: var(--tr-radius-button, var(--tr-radius-sm));
		font: 600 var(--tr-text-md) / 1 var(--tr-font-sans);
		text-decoration: none;
		white-space: nowrap;
		cursor: pointer;
		user-select: none;
		transition:
			background-color var(--tr-dur) var(--tr-ease),
			box-shadow var(--tr-dur) var(--tr-ease),
			transform var(--tr-release-dur, var(--tr-dur-move-fast)) var(--tr-release-ease, var(--tr-ease-spring, var(--tr-ease))),
			background-position var(--_sweep, 0s) var(--tr-ease);
	}
	/* a constrained button shrinks: the label ends in an ellipsis and the icons stay whole */
	.label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.tr-btn > :global(svg), .tr-btn > :global(.tr-icon), .spinner { flex: none; }
	.tr-btn[data-size='sm'] { height: var(--tr-control-h-sm); min-width: var(--tr-control-h-sm); padding: 0 8px; font-size: var(--tr-text-sm); }
	.tr-btn[data-size='lg'] { height: var(--tr-control-h-lg); min-width: var(--tr-control-h-lg); padding: 0 16px; font-size: var(--tr-text-lg); }
	.tr-btn[data-icon-only='true'] { padding: 0; }

	.tr-btn[data-intent='neutral'] { --c: var(--tr-on-surface); --ct: var(--tr-on-surface); --on: var(--tr-surface); --cc: var(--tr-surface-container-high); --on-cc: var(--tr-on-surface); }
	.tr-btn[data-intent='secondary'] { --c: var(--tr-secondary); --ct: var(--tr-secondary-text, var(--tr-secondary)); --on: var(--tr-on-secondary); --cc: var(--tr-secondary-container); --on-cc: var(--tr-on-secondary-container); }
	.tr-btn[data-intent='accent'] { --c: var(--tr-accent); --ct: var(--tr-accent-text, var(--tr-accent)); --on: var(--tr-on-accent); --cc: var(--tr-accent-container); --on-cc: var(--tr-on-accent-container); }
	.tr-btn[data-intent='success'] { --c: var(--tr-success); --ct: var(--tr-success); --on: var(--tr-on-success); --cc: var(--tr-success-container); --on-cc: var(--tr-on-success-container); }
	.tr-btn[data-intent='warning'] { --c: var(--tr-warning); --ct: var(--tr-warning); --on: var(--tr-on-warning); --cc: var(--tr-warning-container); --on-cc: var(--tr-on-warning-container); }
	.tr-btn[data-intent='danger'] { --c: var(--tr-danger); --ct: var(--tr-danger); --on: var(--tr-on-danger); --cc: var(--tr-danger-container); --on-cc: var(--tr-on-danger-container); }

	/* Primary filled: solid, high contrast */
	/* three image layers over the fill: a sweep a theme can run across on hover (--tr-button-sweep), its own image (lighting, a tint), and
	   a sheen that blends the fill into another colour toward the end (--tr-button-sheen; transparent, so invisible, unless set) */
	.tr-btn[data-variant='filled'] {
		background: var(--c); color: var(--on); box-shadow: var(--tr-button-filled-shadow, var(--tr-elevation-1));
		background-image: var(--tr-button-sweep, none), var(--tr-button-filled-image, none), linear-gradient(120deg, transparent 30%, var(--tr-button-sheen, transparent));
		background-size: 300% 100%, auto, auto; background-position: 100% 0, 0 0, 0 0; background-repeat: no-repeat, repeat, repeat;
	}
	.tr-btn[data-variant='filled']:hover:not(:disabled):not([aria-disabled='true']) { background-color: color-mix(in srgb, var(--on) 10%, var(--c)); }
	/* the sweep crosses once on hover (no travel under reduced motion) and snaps back when the pointer leaves */
	.tr-btn[data-variant='filled']:hover:not(:disabled):not([aria-disabled='true']) { --_sweep: calc(var(--tr-button-sweep-dur, 700ms) * var(--tr-motion-distance)); background-position: 0 0, 0 0, 0 0; }
	/* Tonal: low-contrast container, strong label — dense toolbars */
	.tr-btn[data-variant='tonal'] { background: var(--cc); color: var(--on-cc); box-shadow: var(--tr-button-tonal-shadow, none); }
	.tr-btn[data-variant='tonal']:hover:not(:disabled):not([aria-disabled='true']) { background: color-mix(in srgb, var(--on-cc) 10%, var(--cc)); }
	/* Outlined: precise 1px border */
	.tr-btn[data-variant='outlined'] { border-color: var(--tr-outline); color: var(--ct); background: transparent; box-shadow: var(--tr-button-outlined-shadow, none); }
	.tr-btn[data-variant='outlined']:hover:not(:disabled):not([aria-disabled='true']) { background: color-mix(in srgb, var(--c) 8%, transparent); }
	.tr-btn[data-variant='minimal'] { color: var(--ct); background: transparent; }
	.tr-btn[data-variant='minimal']:hover:not(:disabled):not([aria-disabled='true']) { background: color-mix(in srgb, var(--c) 10%, transparent); }

	/* FAB: round, lifted, icon-only; the consumer positions it */
	.tr-btn[data-variant='fab'] { padding: 0; border-radius: 50%; background: var(--cc); color: var(--on-cc); box-shadow: var(--tr-elevation-3); }
	.tr-btn[data-variant='fab'][data-size='sm'] { width: var(--tr-control-h-sm); }
	.tr-btn[data-variant='fab']:not([data-size='sm']):not([data-size='lg']) { width: var(--tr-control-h); }
	.tr-btn[data-variant='fab'][data-size='lg'] { width: var(--tr-control-h-lg); }
	.tr-btn[data-variant='fab']:hover:not(:disabled):not([aria-disabled='true']) { background: color-mix(in srgb, var(--on-cc) 10%, var(--cc)); box-shadow: var(--tr-elevation-4); }
	.tr-btn[data-variant='fab']:focus-visible { box-shadow: var(--tr-elevation-3), var(--tr-focus-ring); }
	.tr-btn[data-variant='fab'][aria-pressed='true'] { box-shadow: inset 0 0 0 2px var(--c), var(--tr-elevation-3); }
	.tr-btn[data-variant='fab'][aria-pressed='true']:hover:not(:disabled):not([aria-disabled='true']) { box-shadow: inset 0 0 0 2px var(--c), var(--tr-elevation-4); }

	/* Pressed: the intent's container with a 2px intent ring, the same on every variant (a filled button flips to it, tonal gains the ring) */
	.tr-btn[aria-pressed='true'][data-variant] { background: var(--cc); color: var(--on-cc); border-color: transparent; box-shadow: inset 0 0 0 2px var(--c); }
	.tr-btn[aria-pressed='true'][data-variant]:hover:not(:disabled):not([aria-disabled='true']) { background: color-mix(in srgb, var(--on-cc) 10%, var(--cc)); }
	.tr-btn[aria-pressed='true'][data-variant]:focus-visible { box-shadow: inset 0 0 0 2px var(--c), var(--tr-focus-ring); }
	.tr-btn:active:not(:disabled):not([aria-disabled='true']) { transform: var(--tr-press-transform, scale(calc(1 - var(--tr-press-scale, 0.02) * var(--tr-motion-distance)))); }
	/* the press (going down) can be timed apart from the release (the resting transition above springs back) */
	.tr-btn:active:not(:disabled):not([aria-disabled='true']) { transition-duration: var(--tr-dur), var(--tr-dur), var(--tr-press-dur, var(--tr-dur-move-fast)), var(--_sweep, 0s); transition-timing-function: var(--tr-ease), var(--tr-ease), var(--tr-press-ease, var(--tr-ease-spring, var(--tr-ease))), var(--tr-ease); }
	.tr-btn:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.tr-btn:disabled, .tr-btn[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; box-shadow: none; }
	/* soft disabled stays focusable, so it keeps its focus ring (the rule above clears every other shadow, including a variant's own) */
	.tr-btn[aria-disabled='true']:focus-visible { box-shadow: var(--tr-focus-ring); }

	/* #440/#442/#448: the badge is placed from the button's centre, never from its edges, so a taller box (a 44px touch target, a
	   comfortable density) does not push it off a 48px app bar. It never sticks out of the padding box more than 6px over the top;
	   past the inline end, 6px with a label or at sm and 10px on an icon-only md or lg button (#448: was 6px, which pushed a wide count
	   back over a 16px icon at the default size; sm keeps 6px because its icon is only 4px, or 2px in compact, from the button's edge,
	   so with the 2px ring and a 6px Toolbar gap more would reach a neighbour's icon).
	   - Its width is known to CSS: data-digits (the text's length, 1 to 4: "999+" at most, countMax is clamped to fit) sets --_n and
	     the width is n tabular digits (1ch each; "+" is as wide) plus 4px either side (2px from 3 characters, so "99+" still clears
	     the icon's centre on a 44px target), at least 16px; so the placement below is clamped without measuring anything. "9+" is two
	     characters, like "12".
	   - The dot (countDisplay="dot", data-dot) is an 8px circle with the same 2px ring: half the badge's height. It is anchored the same
	     way, with a 4px overlap instead of 6px, so on an icon it is centred on the glyph's top inline-end corner; with a label it sits
	     4px over the top and past the inline end of a button up to 32px tall.
	   - With a label it stays at the inline-end corner: 6px over the top of a button up to 32px tall, as before, and never more
	     than 22px above the centre, so a 44px touch target keeps it inside a 48px bar.
	   - On an icon-only button (a fab, a link, a collapsed label) it sits on the centred glyph's top inline-end corner: its lower
	     inline-start corner overlaps the glyph's upper inline-end corner by --_ov (6px) each way, and a wide count (12, 99+) grows
	     toward the inline end, away from the icon. Where that would stick out more than the limit (a small fine-pointer button) it is
	     pushed back over the icon, only as far as the limit needs, but never past the button's inline start (onto the previous control):
	     inset-inline-start is max(0px, min(corner, 100% + limit - width)) and top is max(-6px, corner). Only a 4-character count on a
	     sm button is wider than the button plus the limit; it then sticks out further past the end. The glyph box is the one Button renders, --_icon (16px, 20px at lg: the size it passes to Icon, a custom
	     snippet icon included); a right icon alone and the 14px spinner are centred the same way.
	   Logical insets mirror it in RTL. In forced colors the badge and the dot (an empty box, painted only with a background and a
	   shadow, which forced colors drop) keep their paint in system colours: CanvasText with a Canvas ring and Canvas text. */
	.count {
		--_icon: 16px;
		--_n: 1;
		--_pad: 8px;
		--_ov: 6px;
		--_h: 16px;
		--_w: max(16px, calc(var(--_n) * 1ch + var(--_pad)));
		--_icon-top: max(-6px, calc(50% - var(--_icon) / 2 + var(--_ov) - var(--_h)));
		--_end: 10px;
		--_icon-start: max(0px, min(calc(50% + var(--_icon) / 2 - var(--_ov)), calc(100% + var(--_end) - var(--_w))));
		position: absolute; top: max(-6px, calc(50% - 22px)); inset-inline-end: -6px; width: var(--_w); height: var(--_h); box-sizing: border-box;
		display: grid; place-items: center; border-radius: var(--tr-radius-pill);
		background: var(--tr-danger); color: var(--tr-on-danger); box-shadow: 0 0 0 2px var(--tr-surface);
		font: 700 var(--tr-text-xs) / 1 var(--tr-font-sans); font-variant-numeric: tabular-nums; white-space: nowrap; pointer-events: none;
	}
	.count[data-digits='2'] { --_n: 2; }
	.count[data-digits='3'] { --_n: 3; --_pad: 4px; }
	.count[data-digits='4'] { --_n: 4; --_pad: 4px; }
	.count[data-dot] { --_w: 8px; --_h: 8px; --_ov: 4px; top: max(-4px, calc(50% - 20px)); inset-inline-end: -4px; border-radius: 50%; }
	.tr-btn[data-size='lg'] .count { --_icon: 20px; }
	.tr-btn[data-size='sm'] .count { --_end: 6px; }
	.tr-btn[data-icon-only='true'] .count { top: var(--_icon-top); inset-inline-start: var(--_icon-start); inset-inline-end: auto; }
	@media (forced-colors: active) {
		.count { forced-color-adjust: none; background: CanvasText; color: Canvas; box-shadow: 0 0 0 2px Canvas; }
	}
	.spinner {
		width: 14px; height: 14px; border-radius: 50%;
		border: 2px solid currentColor; border-right-color: transparent;
		animation: spin calc(0.7s * var(--tr-spin-factor)) linear infinite;
	}
	@keyframes spin { to { transform: rotate(360deg); } }
</style>
