<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { IconSource } from '../types.js';
	import { googleLogo, microsoftLogo, appleLogo, facebookLogo, githubLogo } from './ProviderLogos.svelte';
	import type { LogoContext } from './ProviderLogos.svelte';

	/** The colours of one theme: the button fill, an optional 1px inside border, the text colour and, if it differs, the logo colour. */
	export type ProviderPalette = { bg: string; border?: string; fg: string; logo?: string };
	export type { LogoContext };
	/** A button's call-to-action wording: one string for every variant, or one per variant. */
	export type ProviderLabels = string | Record<'signin' | 'signup' | 'continue', string>;

	/**
	 * Translation of the button text. Brand names are not translated: each function gets the provider's `name` (“GitHub”) and its English
	 * wording (`english`, the provider's own `label`, which brand guidelines may fix), so the default keeps it and a translation writes its own phrase.
	 */
	export type ProviderButtonLabels = {
		/** Text for `text="signin"`. */
		signin: (provider: string, english: string) => string;
		/** Text for `text="signup"`. */
		signup: (provider: string, english: string) => string;
		/** Text for `text="continue"`. */
		continue: (provider: string, english: string) => string;
	};
	const DEFAULTS: ProviderButtonLabels = { signin: (_p, english) => english, signup: (_p, english) => english, continue: (_p, english) => english };
	/**
	 * Everything that makes a provider button: its name, wording, logo, colours and metrics. The built-in {@link providers} are
	 * plain `ProviderSpec`s, so a custom one has the same shape. The consumer is responsible for following the identity
	 * provider's own brand rules when defining one.
	 */
	export type ProviderSpec = {
		/** The provider's display name, e.g. `Okta` (also the lower-cased `data-provider` of a spec passed as an object). */
		name: string;
		/** The wording: a string used for all three variants, or `{ signin, signup, continue }`. */
		label: ProviderLabels;
		/**
		 * The logo: a snippet that renders your own `<svg>` (given a {@link LogoContext}; never `{@html}`) or an icon source
		 * (a built-in icon name or an `IconDef`, drawn in the logo colour). Omit it for a text-only button.
		 */
		logo?: Snippet<[LogoContext]> | IconSource;
		/** Palettes for `light` and `dark`; `neutral` falls back to `light` when omitted. */
		themes: { light: ProviderPalette; dark: ProviderPalette; neutral?: ProviderPalette };
		/** What `theme="auto"` uses in the light and dark colour scheme: a theme name or an inline palette. Default `light` then `dark`. */
		auto?: { light: 'light' | 'dark' | 'neutral' | ProviderPalette; dark: 'light' | 'dark' | 'neutral' | ProviderPalette };
		/** The CSS `font` shorthand, e.g. `500 14px/20px Roboto, Arial, sans-serif`. Fonts are never bundled. Default `500 14px/20px` in the truss sans stack. */
		font?: string;
		/** The corner radius in px of a `rectangular` button (default 4). `pill` is always fully rounded. */
		radius?: number;
		/** The shapes the provider's guidelines allow (default both). Any other `shape` falls back to the first one listed. */
		shapes?: readonly ('rectangular' | 'pill')[];
		/** The button height in px (default 40). */
		height?: number;
		/** The logo box in px, as a size or `[width, height]` (default 20). */
		logoSize?: number | readonly [number, number];
		/** The logo box when `iconOnly` (default: `logoSize`). */
		iconLogoSize?: number | readonly [number, number];
		/** The space before the logo and after the text in px, as `[start, end]` (default `[12, 12]`). Includes the 1px border. */
		padding?: readonly [number, number];
		/** The space between the logo and the text in px (default 10). */
		gap?: number;
	};

	/** The built-in providers. Spread one to tweak it, e.g. `{ ...providers.github, label: 'Log in with GitHub' }`. */
	export const providers = {
		google: {
			name: 'Google',
			label: { signin: 'Sign in with Google', signup: 'Sign up with Google', continue: 'Continue with Google' },
			logo: googleLogo,
			themes: {
				light: { bg: '#FFFFFF', border: '#747775', fg: '#1F1F1F' },
				dark: { bg: '#131314', border: '#8E918F', fg: '#E3E3E3' },
				neutral: { bg: '#F2F2F2', fg: '#1F1F1F' }
			},
			font: "500 14px/20px Roboto, 'Helvetica Neue', Arial, var(--tr-font-sans)"
		},
		microsoft: {
			name: 'Microsoft',
			// the guidelines allow only "Sign in with Microsoft" (or the short "Sign in"): sign up and continue use the sign-in wording
			label: { signin: 'Sign in with Microsoft', signup: 'Sign in with Microsoft', continue: 'Sign in with Microsoft' },
			logo: microsoftLogo,
			themes: {
				light: { bg: '#FFFFFF', border: '#8C8C8C', fg: '#5E5E5E' },
				dark: { bg: '#2F2F2F', fg: '#FFFFFF' }
			},
			font: "600 15px/20px 'Segoe UI', 'Segoe UI Web (West European)', -apple-system, BlinkMacSystemFont, Roboto, 'Helvetica Neue', sans-serif",
			radius: 0,
			shapes: ['rectangular'],
			height: 41,
			logoSize: 21,
			padding: [12, 12],
			gap: 12
		},
		apple: {
			name: 'Apple',
			label: { signin: 'Sign in with Apple', signup: 'Sign up with Apple', continue: 'Continue with Apple' },
			logo: appleLogo,
			// the "white with outline" style is the light button and "black" the dark one; the plain white style is reached through `auto` on a dark page
			themes: {
				light: { bg: '#FFFFFF', border: '#000000', fg: '#000000' },
				dark: { bg: '#000000', fg: '#FFFFFF' }
			},
			auto: { light: 'dark', dark: { bg: '#FFFFFF', fg: '#000000' } },
			font: "500 19px/1 -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Helvetica Neue', Helvetica, Arial, sans-serif",
			radius: 6,
			height: 44,
			logoSize: [24, 44],
			iconLogoSize: 44,
			padding: [0, 14],
			gap: 0
		},
		facebook: {
			name: 'Facebook',
			// the login guidelines name only "Continue with Facebook" and "Login with Facebook"
			label: { signin: 'Login with Facebook', signup: 'Continue with Facebook', continue: 'Continue with Facebook' },
			logo: facebookLogo,
			// Facebook blue with a white logo; black and white is the sanctioned fallback
			themes: {
				light: { bg: '#1877F2', fg: '#FFFFFF' },
				dark: { bg: '#000000', fg: '#FFFFFF' }
			},
			auto: { light: 'light', dark: 'light' },
			font: "600 14px/20px Helvetica, Arial, sans-serif",
			logoSize: 20,
			padding: [12, 12],
			gap: 8
		},
		github: {
			name: 'GitHub',
			label: { signin: 'Sign in with GitHub', signup: 'Sign up with GitHub', continue: 'Continue with GitHub' },
			logo: githubLogo,
			// the Invertocat is only ever black or white: the highest-contrast one for the button
			themes: {
				light: { bg: '#FFFFFF', border: '#D1D9E0', fg: '#1F2328', logo: '#000000' },
				dark: { bg: '#24292F', fg: '#FFFFFF', logo: '#FFFFFF' },
				neutral: { bg: '#F6F8FA', border: '#D1D9E0', fg: '#1F2328', logo: '#000000' }
			},
			font: "500 14px/20px -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif",
			radius: 6,
			logoSize: 20
		}
	} as const satisfies Record<string, ProviderSpec>;
	export type Provider = keyof typeof providers;

	/** Specs registered with {@link registerProvider}: static, shared by every render (register at startup, before rendering). */
	const registry: Record<string, ProviderSpec> = {};
	/** Registers a custom provider app-wide, so `<ProviderButton provider="okta" />` works. Call it once at startup (it is just a static lookup, so SSR is unaffected). */
	export function registerProvider(id: string, spec: ProviderSpec): void {
		registry[id] = spec;
	}
	/** Resolves a built-in id, a registered id or a spec object. An unknown id gives a text-only button named after it. */
	export function resolveProvider(p: string | ProviderSpec): ProviderSpec {
		if (typeof p === 'object') return p;
		return (providers as Record<string, ProviderSpec>)[p] ?? registry[p] ?? { name: p, label: { signin: `Sign in with ${p}`, signup: `Sign in with ${p}`, continue: `Sign in with ${p}` }, themes: providers.google.themes };
	}
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import GeneratedStyle from './GeneratedStyle.svelte';
	import SsrStyle from './SsrStyle.svelte';
	import { csstext } from '../cssvars.js';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import type { SharedHandlers, WithoutHandlers } from '../element-events.js';
	import { isSafeCssValue, safeColor } from '../color.js';
	import Icon from '../icons/Icon.svelte';

	type Common = SharedHandlers<HTMLButtonElement & HTMLAnchorElement> & {
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ProviderButtonLabels>;
		/** A built-in (`google`, `microsoft`, `apple`, `facebook`, `github`), an id given to `registerProvider`, or a {@link ProviderSpec} object. */
		provider?: Provider | (string & {}) | ProviderSpec;
		/** `light`, `dark` and `neutral` use the provider's fixed colours; `auto` follows the truss colour scheme (each provider says which palette it picks). */
		theme?: 'light' | 'dark' | 'neutral' | 'auto';
		/** `rectangular` or `pill`; a provider whose guidelines forbid a shape falls back to the closest allowed one. With `iconOnly`, `rectangular` is a square and `pill` a circle. */
		shape?: 'rectangular' | 'pill';
		/** The wording: "Sign in with X", "Sign up with X" or "Continue with X" (a provider that allows fewer variants falls back). */
		text?: 'signin' | 'signup' | 'continue';
		/** Show only the logo, in a square. The wording becomes the `aria-label`. */
		iconOnly?: boolean;
		/** Shows a spinner beside the logo and sets `aria-busy`; the button is not actionable while loading. */
		loading?: boolean;
	};
	/** With `href` the button renders an `<a>`. A `disabled` or `loading` link falls back to a real `<button>`, as `Button` does. */
	type AsAnchor = Common & WithoutHandlers<HTMLAnchorAttributes> & { href: string; disabled?: boolean; type?: undefined };
	type AsButton = Common & WithoutHandlers<HTMLButtonAttributes> & { href?: undefined; target?: never; rel?: never; download?: never; hreflang?: never };
	type Props = AsAnchor | AsButton;

	let {
		provider = 'google',
		theme = 'light',
		shape = 'rectangular',
		text = 'signin',
		iconOnly = false,
		loading = false,
		href,
		type = 'button',
		disabled,
		onclick,
		class: klass = '',
		labels,
		...rest
	}: Props = $props();
	const L = useLabels('ProviderButton', DEFAULTS, () => labels);

	const uid = $props.id();
	const def = $derived(resolveProvider(provider));
	const label = $derived(L[text](def.name, typeof def.label === 'string' ? def.label : def.label[text]));
	const eShape = $derived((def.shapes ?? ['rectangular', 'pill']).includes(shape) ? shape : (def.shapes ?? ['rectangular'])[0]);
	const asLink = $derived(!!href && !disabled && !loading);
	const anchorOnly = ['target', 'rel', 'download', 'hreflang', 'ping', 'referrerpolicy', 'media'];
	const buttonRest = $derived(href ? Object.fromEntries(Object.entries(rest).filter(([k]) => !anchorOnly.includes(k))) : rest) as HTMLButtonAttributes;
	const anchorRest = $derived(rest as HTMLAnchorAttributes);
	const rel = $derived(anchorRest.rel ?? (anchorRest.target === '_blank' ? 'noopener noreferrer' : undefined));
	// A custom provider's metrics and font may come from configuration (JSON can hold strings where numbers are expected) and reach a
	// stylesheet: a metric that is not a finite number, or a font `isSafeCssValue` refuses, is replaced by the default.
	const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
	const pair = (v: unknown, d: number): [number, number] => (Array.isArray(v) ? [num(v[0], d), num(v[1], d)] : [num(v, d), num(v, d)]);
	const FONT = '500 14px/20px var(--tr-font-sans)';
	// quoted family names ('Helvetica Neue', 'Segoe UI Web (West European)') are fine as long as they hold nothing that could leave the string
	const safeFont = (f: unknown) => (typeof f === 'string' && isSafeCssValue(f.replace(/'[\w .()-]*'|"[\w .()-]*"/g, 'x')) ? f : FONT);
	const h = $derived(num(def.height, 40));
	const box = $derived(pair((iconOnly ? def.iconLogoSize : undefined) ?? def.logoSize, 20));
	/** The metrics as custom properties; the padding includes the 1px border, so the logo keeps its distance from the edge. */
	const layout = $derived(
		`--pb-h:${h}px;--pb-r:${num(def.radius, 4)}px;--pb-ps:${num(def.padding?.[0], 12)}px;--pb-pe:${num(def.padding?.[1], 12)}px;--pb-gap:${num(def.gap, 10)}px;--pb-lw:${box[0]}px;--pb-lh:${box[1]}px;--pb-font:${safeFont(def.font)}`
	);
	/** The palette per theme is set as custom properties so `auto` can switch them in CSS (no JS, no flash on the server). A custom provider's colours
	 * may come from configuration and reach a stylesheet: one that `safeColor` refuses is not used (the fill and text fall back to the surface tokens). */
	const colours = (p: ProviderPalette) => {
		const fg = safeColor(p.fg) ?? 'var(--tr-on-surface)', border = safeColor(p.border);
		return `--pb-fill:${safeColor(p.bg) ?? 'var(--tr-surface)'};--pb-stroke:${border ?? 'transparent'};--pb-text:${fg};--pb-logo:${safeColor(p.logo) ?? fg};--pb-bw:${border ? '1px' : '0px'}`;
	};
	const pick = (t: 'light' | 'dark' | 'neutral' | ProviderPalette) => (typeof t === 'string' ? (def.themes[t] ?? def.themes.light) : t);
	const palette = (t: 'light' | 'dark' | 'neutral') => colours(pick(t));
	const style = $derived(layout + ';' + (theme === 'auto' ? '' : palette(theme)));
	const autoLight = $derived(colours(pick(def.auto?.light ?? 'light')));
	const autoDark = $derived(colours(pick(def.auto?.dark ?? 'dark')));
	const cls = $derived('tr-pb ' + (klass || ''));
	const nameAttrs = $derived(iconOnly ? { 'aria-label': label } : {});
	const pid = $derived(typeof provider === 'string' ? provider : def.name.toLowerCase());
	const sel = $derived(`.tr-pb[data-pb="${uid}"]`);
	const ctx = $derived({ id: uid, iconOnly });
	const logo = $derived(def.logo);
</script>

<SsrStyle {uid} rules={{ '': style }} />
<svelte:head>
	{#if theme === 'auto'}
		<GeneratedStyle css={`${sel}{${autoLight}}@media (prefers-color-scheme: dark){:root:not([data-theme=light]) ${sel}{${autoDark}}}:root[data-theme=dark] ${sel}{${autoDark}}`} />
	{/if}
</svelte:head>

{#snippet content()}
	{#if logo}
		<span class="logo" aria-hidden="true">
			{#if typeof logo === 'string' || (typeof logo === 'object' && logo !== null)}
				<Icon name={logo} size={Math.min(box[0], box[1])} />
			{:else}
				{@render (logo as Snippet<[LogoContext]>)(ctx)}
			{/if}
		</span>
	{/if}
	{#if loading}<span class="spinner" aria-hidden="true"></span>{/if}
	{#if !iconOnly}<span class="label">{label}</span>{/if}
{/snippet}

{#if asLink}
	<a class={cls} data-sv={uid} {@attach csstext(() => style)} data-pb={uid} data-theme={theme} data-shape={eShape} data-provider={pid} data-icon-only={iconOnly} {...nameAttrs} {...anchorRest} onclick={onclick as HTMLAnchorAttributes['onclick']} {href} {rel}>
		{@render content()}
	</a>
{:else}
	<button class={cls} data-sv={uid} {@attach csstext(() => style)} data-pb={uid} data-theme={theme} data-shape={eShape} data-provider={pid} data-icon-only={iconOnly} {...nameAttrs} {type} disabled={disabled || loading} aria-busy={loading || undefined} {...buttonRest} onclick={onclick as HTMLButtonAttributes['onclick']}>
		{@render content()}
	</button>
{/if}

<style>
	/* The metrics come from the provider spec as custom properties (Google: 40px tall, 12px before the 20px logo, 10px after it, 12px after the text, Roboto Medium 14/20). */
	.tr-pb {
		position: relative;
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--pb-gap);
		height: var(--pb-h);
		min-width: var(--pb-h);
		padding: 0 max(0px, calc(var(--pb-pe) - var(--pb-bw, 1px))) 0 max(0px, calc(var(--pb-ps) - var(--pb-bw, 1px)));
		border: var(--pb-bw, 1px) solid var(--pb-stroke);
		border-radius: var(--pb-r);
		background: var(--pb-fill);
		color: var(--pb-text);
		/* the font is never bundled: the app loads it, or the stack falls back */
		font: var(--pb-font);
		text-decoration: none;
		white-space: nowrap;
		cursor: pointer;
		user-select: none;
		-webkit-tap-highlight-color: transparent;
	}
	.tr-pb[data-shape='pill'] { border-radius: calc(var(--pb-h) / 2); }
	.tr-pb[data-icon-only='true'] { width: var(--pb-h); padding: 0; }
	.tr-pb[data-icon-only='true'][data-shape='pill'] { border-radius: 50%; }
	.tr-pb:hover:not(:disabled) { box-shadow: inset 0 0 0 100px color-mix(in srgb, var(--pb-text) 8%, transparent); }
	.tr-pb:active:not(:disabled) { box-shadow: inset 0 0 0 100px color-mix(in srgb, var(--pb-text) 12%, transparent); }
	.tr-pb:focus-visible:not(:disabled) { outline: none; box-shadow: var(--tr-focus-ring); }
	/* disabled dims the text and the outline only; the logo is never recoloured */
	.tr-pb:disabled { cursor: not-allowed; color: color-mix(in srgb, var(--pb-text) 38%, transparent); border-color: color-mix(in srgb, var(--pb-stroke) 38%, transparent); }
	.tr-pb:disabled[aria-busy='true'] { cursor: progress; }
	.logo { flex: none; display: flex; align-items: center; justify-content: center; width: var(--pb-lw); height: var(--pb-lh); color: var(--pb-logo); }
	.logo :global(svg) { display: block; width: 100%; height: 100%; }
	.label { display: block; }
	.spinner {
		flex: none; width: 14px; height: 14px; border-radius: 50%;
		border: 2px solid var(--pb-text); border-right-color: transparent;
		animation: tr-pb-spin calc(0.7s * var(--tr-spin-factor)) linear infinite;
	}
	.tr-pb[data-icon-only='true'] .spinner { position: absolute; right: 3px; bottom: 3px; width: 8px; height: 8px; border-width: 1.5px; }
	@keyframes tr-pb-spin { to { transform: rotate(360deg); } }
</style>
