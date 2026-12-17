<script lang="ts">
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import type { Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import type { IconSource } from '../types.js';
	import type { HTMLAnchorAttributes, HTMLAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import type { SharedHandlers, WithoutHandlers } from '../element-events.js';

	type Base = Omit<SharedHandlers<HTMLDivElement & HTMLButtonElement & HTMLAnchorElement>, 'onclick'> & {
		/** Padding of the body only (the `children` between header and footer): `md` (default) is 16px, `sm` is 8px 12px, `none` removes it so the content can supply its own spacing or a media-only card has none. The header, footer and actions keep their own padding. */
		padding?: 'none' | 'sm' | 'md';
		elevation?: 0 | 1 | 2 | 3;
		/** Edge-to-edge content above the header and body (an image, video or map); clipped to the card's rounded top corners (the card itself does not clip, so popovers inside it are not cut off). */
		media?: Snippet;
		/**
		 * Reserve the media area with a tinted panel and a centred icon while there is no `media` (an image that has not loaded, a card without a picture). `true` uses the `image` icon; an icon name, definition or snippet picks another. Ignored when `media` is set.
		 */
		mediaPlaceholder?: IconSource | true;
		/** Aspect ratio of the `mediaPlaceholder` panel, as a number (`1.5`) or CSS ratio (`'4 / 3'`). Default `16 / 9`. */
		mediaAspect?: number | string;
		header?: Snippet;
		footer?: Snippet;
		/** A row of controls pinned to the bottom edge. Safe in a link card: they stay clickable and are not nested in the link. */
		actions?: Snippet;
		children?: Snippet;
	};
	type AsLink = Base & WithoutHandlers<HTMLAnchorAttributes> & {
		/** Makes the whole card a link (stretched-link pattern: the card is a `div`, the link covers it, and inner actions stay valid). Link attributes (`target`, `rel`, `aria-label`...) go to the link, everything else to the card. */
		href: string | undefined;
		onclick?: undefined;
	};
	type AsButton = Base & WithoutHandlers<HTMLButtonAttributes> & {
		href?: undefined;
		/** Makes the card a button. Do not put controls in `footer` or `actions` of a button card. */
		onclick: (e: MouseEvent) => void;
	};
	type AsStatic = Base & WithoutHandlers<HTMLAttributes<HTMLDivElement>> & {
		/** Accepts an optional `href` so a link can be switched on conditionally. */
		href?: string;
		onclick?: undefined;
	};
	type Props = AsLink | AsButton | AsStatic;

	let {
		padding = 'md',
		elevation = 1,
		href,
		onclick,
		media,
		mediaPlaceholder,
		mediaAspect = '16 / 9',
		header,
		footer,
		actions,
		class: klass = '',
		children,
		...rest
	}: Props = $props();

	/** Attributes that belong on the link of an href card rather than on the card itself. */
	const LINK_ATTRS = ['target', 'rel', 'download', 'hreflang', 'referrerpolicy', 'ping', 'type', 'aria-label', 'aria-labelledby', 'aria-describedby'];
	const split = $derived.by(() => {
		const link: Record<string, unknown> = {};
		const root: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(rest)) (LINK_ATTRS.includes(k) ? link : root)[k] = v;
		return { link, root };
	});
</script>

{#snippet inner()}
	{#if media}<div class="media">{@render media()}</div>
	{:else if mediaPlaceholder}<SsrStyle {uid} rules={{ '': { 'aspect-ratio': mediaAspect } }} /><div class="media ph" data-placeholder data-sv={uid} {@attach cssvars(() => ({ 'aspect-ratio': mediaAspect }))}><Icon name={mediaPlaceholder === true ? 'image' : mediaPlaceholder} size={24} /></div>{/if}
	{#if header}<div class="hd">{@render header()}</div>{/if}
	{#if children}<div class="bd" data-padding={padding}>{@render children()}</div>{/if}
{/snippet}

{#snippet end()}
	{#if footer || actions}
		<div class="end">
			{#if footer}<div class="ft">{@render footer()}</div>{/if}
			{#if actions}<div class="act">{@render actions()}</div>{/if}
		</div>
	{/if}
{/snippet}

{#if href}
	<div class="card {klass}" data-interactive="true" data-elev={elevation} {...split.root}>
		<a class="lnk" {href} {...split.link}>{@render inner()}</a>
		{@render end()}
	</div>
{:else if onclick}
	<button type="button" class="card {klass}" {onclick} data-interactive="true" data-elev={elevation} {...rest as Record<string, unknown>}>{@render inner()}{@render end()}</button>
{:else}
	<div class="card {klass}" data-elev={elevation} {...rest as Record<string, unknown>}>{@render inner()}{@render end()}</div>
{/if}

<style>
	.card { position: relative; display: flex; flex-direction: column; box-sizing: border-box; width: 100%; text-align: left; color: inherit; text-decoration: none; font: inherit; background: var(--tr-card-bg, var(--tr-surface-container-low)); border: 1px solid var(--tr-card-border-color, var(--tr-outline-variant)); border-radius: var(--tr-radius-card, var(--tr-radius-md)); --_ir: calc(var(--tr-radius-card, var(--tr-radius-md)) - 1px); box-shadow: var(--tr-card-shadow, none); transition: box-shadow var(--tr-dur) var(--tr-ease), border-color var(--tr-dur) var(--tr-ease), transform var(--tr-dur-move-fast) var(--tr-ease); }
	.card[data-elev='1'] { box-shadow: var(--tr-elevation-1); }
	.card[data-elev='2'] { box-shadow: var(--tr-elevation-2); }
	.card[data-elev='3'] { box-shadow: var(--tr-elevation-3); }
	.card[data-interactive='true'] { cursor: pointer; }
	.card[data-interactive='true']:hover { border-color: var(--tr-outline); box-shadow: var(--tr-elevation-2); }
	.card[data-interactive='true']:active { transform: scale(calc(1 - 0.005 * var(--tr-motion-distance))); }
	.card[data-interactive='true']:focus-visible, .card:has(.lnk:focus-visible) { outline: none; box-shadow: var(--tr-focus-ring); border-color: var(--tr-primary); }

	/* href card: the link holds the content; its ::after covers the whole card, and controls in the footer sit above it */
	.lnk { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; color: inherit; text-decoration: none; }
	.lnk:focus-visible { outline: none; }
	.lnk::after { content: ''; position: absolute; inset: 0; }
	.end { margin-top: auto; }
	.end :global(:is(a, button, input, select, textarea, summary, [tabindex])) { position: relative; z-index: 1; }

	.media { flex: none; overflow: hidden; border-radius: var(--_ir) var(--_ir) 0 0; line-height: 0; background: var(--tr-surface-container); }
	.media :global(:is(img, video, picture, canvas, svg:not(.tr-icon))) { display: block; width: 100%; height: auto; }
	.ph { display: flex; align-items: center; justify-content: center; color: var(--tr-on-surface-variant); line-height: normal; }
	.hd, .ft { padding: 8px 12px; background: var(--tr-surface-container); }
	.hd { background: var(--tr-card-header-bg, var(--tr-surface-container)); border-bottom: 1px solid var(--tr-outline-variant); font-weight: 700; }
	.ft { border-top: 1px solid var(--tr-outline-variant); }
	/* the header/footer background must not cover the card's rounded border: round the corners that are the card's edge (outer radius minus the 1px border) */
	.card > .hd:first-child, .lnk > .hd:first-child { border-top-left-radius: var(--_ir); border-top-right-radius: var(--_ir); }
	.card > .hd:last-child, .card > .lnk:last-child > .hd:last-child { border-bottom-left-radius: var(--_ir); border-bottom-right-radius: var(--_ir); }
	.end > .ft:last-child { border-bottom-left-radius: var(--_ir); border-bottom-right-radius: var(--_ir); }
	.card > .end:first-child > .ft:first-child { border-top-left-radius: var(--_ir); border-top-right-radius: var(--_ir); }
	.act { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--tr-space-2); padding: 8px 12px; border-top: 1px solid var(--tr-outline-variant); }
	.bd { flex: 1 1 auto; }
	.bd[data-padding='md'] { padding: 16px; }
	.bd[data-padding='sm'] { padding: 8px 12px; }
</style>
