<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import { mount, unmount } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import TooltipTip from './TooltipTip.svelte';
	import { ariaKeyShortcuts } from '../keys.js';
	import { consumeEscape } from '../popover.js';
	import type { Intent, IconSource } from '../types.js';

	type Common = {
		variant?: 'filled' | 'tonal' | 'outlined' | 'minimal';
		intent?: Intent;
		size?: 'sm' | 'md' | 'lg';
		/** A built-in glyph name, a `{ path, viewBox? }` definition or a snippet. */
		icon?: IconSource;
		rightIcon?: IconSource;
		loading?: boolean;
		/** A key combination (`mod+s`) shown in a hover/focus tooltip beside the label, never inline, and exposed as `aria-keyshortcuts`. Display only: bind the key with `registerCommand` or `hotkeys`. */
		shortcut?: string;
		/**
		 * Collapse to an icon-only button below this viewport width in px (`640` hides the label under 640px). The label stays in the DOM
		 * (visually hidden), `aria-label` and `title` are set from its text unless you pass your own, and it is plain CSS, so server
		 * rendering has no layout shift. Needs `icon` and a label; without them it is ignored.
		 */
		collapseLabelBelow?: number;
		children?: Snippet;
	};
	/**
	 * With `href` the button renders an `<a>` and accepts anchor attributes (`target`, `rel`, `download`, ...).
	 * A `disabled` or `loading` link falls back to a real `<button>` (no navigation is possible, and the
	 * disabled state is exposed natively); anchor-only attributes are not forwarded in that case.
	 */
	type AsAnchor = Common & Omit<HTMLAnchorAttributes, 'children'> & { href: string; disabled?: boolean; type?: undefined; pressed?: undefined; toggle?: undefined; onpressedchange?: undefined };
	type AsButton = Common & Omit<HTMLButtonAttributes, 'children'> & {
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
		collapseLabelBelow,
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
	/**
	 * The shortcut tooltip is mounted into <body> (or the enclosing <dialog>, which sits in the top layer) instead of wrapping the
	 * button, so `.tr-btn` stays a direct child of ButtonGroup and InputGroup.
	 */
	$effect(() => {
		const node = el;
		if (!shortcut || !node) return;
		let timer: ReturnType<typeof setTimeout>;
		let tip: ReturnType<typeof mount> | undefined;
		let before: string | null = null;
		const show = (now: boolean) => {
			clearTimeout(timer);
			timer = setTimeout(() => {
				if (tip) return;
				const text = node.getAttribute('aria-label') ?? node.textContent!.trim(); // an element's textContent is never null
				before = node.getAttribute('aria-describedby');
				node.setAttribute('aria-describedby', before ? `${before} ${uid}-tip` : `${uid}-tip`);
				tip = mount(TooltipTip, { target: node.closest('dialog') ?? document.body, props: { anchor: node, id: `${uid}-tip`, text, shortcut } });
			}, now ? 0 : 350);
		};
		const hide = () => {
			clearTimeout(timer);
			if (!tip) return;
			unmount(tip);
			tip = undefined;
			if (before) node.setAttribute('aria-describedby', before); else node.removeAttribute('aria-describedby');
		};
		const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && tip) { consumeEscape(e); hide(); } };
		const enter = () => show(false), focus = () => show(true);
		node.addEventListener('pointerenter', enter);
		node.addEventListener('pointerleave', hide);
		node.addEventListener('pointerdown', hide);
		node.addEventListener('focusin', focus);
		node.addEventListener('focusout', hide);
		addEventListener('keydown', esc);
		return () => {
			hide();
			node.removeEventListener('pointerenter', enter);
			node.removeEventListener('pointerleave', hide);
			node.removeEventListener('pointerdown', hide);
			node.removeEventListener('focusin', focus);
			node.removeEventListener('focusout', hide);
			removeEventListener('keydown', esc);
		};
	});

	const collapse = $derived(icon && children && collapseLabelBelow && collapseLabelBelow > 0 ? Math.floor(collapseLabelBelow) : 0);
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
	const collapseStyle = $derived(
		`<style>@media (max-width: ${collapse - 1}px) { .tr-btn[data-collapse="${uid}"] { padding: 0 !important; gap: 0; } .tr-btn[data-collapse="${uid}"] > .label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } }</style>`
	);
	const nameAttrs = $derived(collapse ? { 'aria-label': labelText, title: shortcut ? undefined : labelText } : {});
	const iconPx = $derived(size === 'lg' ? 20 : 16) as 16 | 20;
	const asLink = $derived(!!href && !disabled && !loading);
	/** Attributes that only make sense on an anchor are dropped when a disabled/loading link becomes a button. */
	const anchorOnly = ['target', 'rel', 'download', 'hreflang', 'ping', 'referrerpolicy', 'media'];
	const buttonRest = $derived(href ? Object.fromEntries(Object.entries(rest).filter(([k]) => !anchorOnly.includes(k))) : rest) as HTMLButtonAttributes;
	const anchorRest = $derived(rest as HTMLAnchorAttributes);
	/** `target="_blank"` without an explicit `rel` gets `noopener noreferrer`. */
	const rel = $derived(anchorRest.rel ?? (anchorRest.target === '_blank' ? 'noopener noreferrer' : undefined));
	/** Built here, not in the template: `tr-btn {klass}` would add an unreachable `?? ''` branch (klass defaults to ''). */
	const ariaPressed = $derived(toggle || pressed !== undefined ? !!pressed : undefined);
	const click = (e: MouseEvent & { currentTarget: HTMLButtonElement }) => {
		(onclick as ((e: MouseEvent) => void) | undefined)?.(e);
		if (!toggle || e.defaultPrevented) return;
		pressed = !pressed;
		onpressedchange?.(pressed);
	};
	const btnClass = $derived('tr-btn ' + (klass || ''));
</script>

<svelte:head>
	{#if collapse}
		<!-- CSS only: `collapse` is a floored number and `uid` is Svelte's generated id, so no user text reaches the markup. A <style> child would not interpolate. -->
		{@html collapseStyle}
	{/if}
</svelte:head>

{#snippet content()}
	{#if loading}<span class="spinner" aria-hidden="true"></span>{:else if icon}<Icon name={icon} size={iconPx} />{/if}
	{#if children}<span class="label">{@render children()}</span>{/if}
	{#if rightIcon}<Icon name={rightIcon} size={iconPx} />{/if}
{/snippet}

{#if asLink}
	<a bind:this={el} class={btnClass} data-variant={variant} data-intent={intent} data-size={size} data-icon-only={!children} data-collapse={collapse ? uid : undefined} {...nameAttrs} aria-keyshortcuts={shortcut ? ariaKeyShortcuts(shortcut) : undefined} {...anchorRest} onclick={onclick as HTMLAnchorAttributes["onclick"]} {href} {rel}>
		{@render content()}
	</a>
{:else}
	<button
		bind:this={el}
		class={btnClass}
		data-variant={variant}
		data-intent={intent}
		data-size={size}
		data-icon-only={!children}
		data-collapse={collapse ? uid : undefined}
		{...nameAttrs}
		{type}
		disabled={disabled || loading}
		aria-busy={loading || undefined}
		aria-keyshortcuts={shortcut ? ariaKeyShortcuts(shortcut) : undefined}
		aria-pressed={ariaPressed}
		{...buttonRest}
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
		padding: 0 12px;
		border: 1px solid transparent;
		border-radius: var(--tr-radius-sm);
		font: 600 var(--tr-text-md) / 1 var(--tr-font-sans);
		text-decoration: none;
		white-space: nowrap;
		cursor: pointer;
		user-select: none;
		transition:
			background-color var(--tr-dur) var(--tr-ease),
			box-shadow var(--tr-dur) var(--tr-ease),
			transform var(--tr-dur-fast) var(--tr-ease);
	}
	.tr-btn[data-size='sm'] { height: var(--tr-control-h-sm); min-width: var(--tr-control-h-sm); padding: 0 8px; font-size: var(--tr-text-sm); }
	.tr-btn[data-size='lg'] { height: var(--tr-control-h-lg); min-width: var(--tr-control-h-lg); padding: 0 16px; font-size: var(--tr-text-lg); }
	.tr-btn[data-icon-only='true'] { padding: 0; }

	.tr-btn[data-intent='neutral'] { --c: var(--tr-on-surface); --ct: var(--tr-on-surface); --on: var(--tr-surface); --cc: var(--tr-surface-container-high); --on-cc: var(--tr-on-surface); }
	.tr-btn[data-intent='secondary'] { --c: var(--tr-secondary); --ct: var(--tr-secondary-text, var(--tr-secondary)); --on: var(--tr-on-secondary); --cc: var(--tr-secondary-container); --on-cc: var(--tr-on-secondary-container); }
	.tr-btn[data-intent='success'] { --c: var(--tr-success); --ct: var(--tr-success); --on: var(--tr-on-success); --cc: var(--tr-success-container); --on-cc: var(--tr-on-success-container); }
	.tr-btn[data-intent='warning'] { --c: var(--tr-warning); --ct: var(--tr-warning); --on: var(--tr-on-warning); --cc: var(--tr-warning-container); --on-cc: var(--tr-on-warning-container); }
	.tr-btn[data-intent='danger'] { --c: var(--tr-danger); --ct: var(--tr-danger); --on: var(--tr-on-danger); --cc: var(--tr-danger-container); --on-cc: var(--tr-on-danger-container); }

	/* Primary filled: solid, high contrast */
	.tr-btn[data-variant='filled'] { background: var(--c); color: var(--on); box-shadow: var(--tr-elevation-1); }
	.tr-btn[data-variant='filled']:hover:not(:disabled) { background: color-mix(in srgb, var(--on) 10%, var(--c)); }
	/* Tonal: low-contrast container, strong label — dense toolbars */
	.tr-btn[data-variant='tonal'] { background: var(--cc); color: var(--on-cc); }
	.tr-btn[data-variant='tonal']:hover:not(:disabled) { background: color-mix(in srgb, var(--on-cc) 10%, var(--cc)); }
	/* Outlined: precise 1px border */
	.tr-btn[data-variant='outlined'] { border-color: var(--tr-outline); color: var(--ct); background: transparent; }
	.tr-btn[data-variant='outlined']:hover:not(:disabled) { background: color-mix(in srgb, var(--c) 8%, transparent); }
	.tr-btn[data-variant='minimal'] { color: var(--ct); background: transparent; }
	.tr-btn[data-variant='minimal']:hover:not(:disabled) { background: color-mix(in srgb, var(--c) 10%, transparent); }

	/* Pressed: the intent's container with a 2px intent ring, the same on every variant (a filled button flips to it, tonal gains the ring) */
	.tr-btn[aria-pressed='true'][data-variant] { background: var(--cc); color: var(--on-cc); border-color: transparent; box-shadow: inset 0 0 0 2px var(--c); }
	.tr-btn[aria-pressed='true'][data-variant]:hover:not(:disabled) { background: color-mix(in srgb, var(--on-cc) 10%, var(--cc)); }
	.tr-btn[aria-pressed='true'][data-variant]:focus-visible { box-shadow: inset 0 0 0 2px var(--c), var(--tr-focus-ring); }
	.tr-btn:active:not(:disabled) { transform: scale(0.98); }
	.tr-btn:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.tr-btn:disabled { opacity: 0.45; cursor: not-allowed; box-shadow: none; }

	.spinner {
		width: 14px; height: 14px; border-radius: 50%;
		border: 2px solid currentColor; border-right-color: transparent;
		animation: spin 0.7s linear infinite;
	}
	@keyframes spin { to { transform: rotate(360deg); } }
</style>
