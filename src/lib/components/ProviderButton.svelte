<script lang="ts" module>
	/**
	 * One entry per provider, so Apple, Microsoft and GitHub can be added later as a new row: its name, the three
	 * call-to-action texts and its fixed-colour theme palettes (the logo is the one Google-specific piece of markup below).
	 * Only Google is defined today.
	 */
	type Palette = { fill: string; stroke: string | null; text: string };
	type ProviderDef = {
		name: string;
		texts: Record<'signin' | 'signup' | 'continue', string>;
		themes: Record<'light' | 'dark' | 'neutral', Palette>;
	};
	export const providers = {
		google: {
			name: 'Google',
			texts: { signin: 'Sign in with Google', signup: 'Sign up with Google', continue: 'Continue with Google' },
			themes: {
				light: { fill: '#FFFFFF', stroke: '#747775', text: '#1F1F1F' },
				dark: { fill: '#131314', stroke: '#8E918F', text: '#E3E3E3' },
				neutral: { fill: '#F2F2F2', stroke: null, text: '#1F1F1F' }
			}
		}
	} as const satisfies Record<string, ProviderDef>;
	export type Provider = keyof typeof providers;
</script>

<script lang="ts">
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	type Common = {
		/** The identity provider. Only `'google'` for now. */
		provider?: Provider;
		/** `light`, `dark` and `neutral` use Google's fixed colours; `auto` is `light` or `dark` following the truss colour scheme. */
		theme?: 'light' | 'dark' | 'neutral' | 'auto';
		/** `rectangular` has a 4px radius; `pill` is fully rounded. With `iconOnly`, `rectangular` is a square and `pill` a circle. */
		shape?: 'rectangular' | 'pill';
		/** The wording: "Sign in with Google", "Sign up with Google" or "Continue with Google". */
		text?: 'signin' | 'signup' | 'continue';
		/** Show only the logo, in a 40px square (or circle). The wording becomes the `aria-label`. */
		iconOnly?: boolean;
		/** Shows a spinner beside the logo and sets `aria-busy`; the button is not actionable while loading. */
		loading?: boolean;
	};
	/** With `href` the button renders an `<a>`. A `disabled` or `loading` link falls back to a real `<button>`, as `Button` does. */
	type AsAnchor = Common & Omit<HTMLAnchorAttributes, 'children'> & { href: string; disabled?: boolean; type?: undefined };
	type AsButton = Common & Omit<HTMLButtonAttributes, 'children'> & { href?: undefined; target?: never; rel?: never; download?: never; hreflang?: never };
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
		...rest
	}: Props = $props();

	const uid = $props.id();
	const def = $derived(providers[provider]);
	const label = $derived(def.texts[text]);
	const asLink = $derived(!!href && !disabled && !loading);
	const anchorOnly = ['target', 'rel', 'download', 'hreflang', 'ping', 'referrerpolicy', 'media'];
	const buttonRest = $derived(href ? Object.fromEntries(Object.entries(rest).filter(([k]) => !anchorOnly.includes(k))) : rest) as HTMLButtonAttributes;
	const anchorRest = $derived(rest as HTMLAnchorAttributes);
	const rel = $derived(anchorRest.rel ?? (anchorRest.target === '_blank' ? 'noopener noreferrer' : undefined));
	/** The palette per theme is set as custom properties so `auto` can switch them in CSS (no JS, no flash on the server). */
	const palette = (t: 'light' | 'dark' | 'neutral') => {
		const p = def.themes[t];
		return `--pb-fill:${p.fill};--pb-stroke:${p.stroke ?? 'transparent'};--pb-text:${p.text};--pb-bw:${p.stroke ? '1px' : '0px'}`;
	};
	const style = $derived(theme === 'auto' ? undefined : palette(theme));
	const autoLight = $derived(palette('light'));
	const autoDark = $derived(palette('dark'));
	const cls = $derived('tr-pb ' + (klass || ''));
	const nameAttrs = $derived(iconOnly ? { 'aria-label': label } : {});
</script>

<svelte:head>
	{#if theme === 'auto'}
		<svelte:element this={'style'}>{`.tr-pb[data-theme=auto]{${autoLight}}@media (prefers-color-scheme: dark){:root:not([data-theme=light]) .tr-pb[data-theme=auto]{${autoDark}}}:root[data-theme=dark] .tr-pb[data-theme=auto]{${autoDark}}`}</svelte:element>
	{/if}
</svelte:head>

{#snippet content()}
	<!-- Google's G logo: the paths from the official sign-in asset bundle, unmodified. Decorative; the name is the text or aria-label. -->
	<svg class="logo" width="20" height="20" viewBox="10 10 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
		<mask id="mask0_{uid}" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="10" y="10" width="20" height="20">
		<path d="M29.3987 18.1814H19.9849V22.0445H25.3598C25.1286 23.294 24.4294 24.3596 23.3676 25.0712C22.4746 25.6716 21.3266 26.0211 19.9849 26.0211C17.3864 26.0211 15.1823 24.2666 14.3947 21.9004C14.1952 21.2989 14.0853 20.6599 14.0853 19.9983C14.0853 19.3367 14.1952 18.6966 14.3947 18.0962C15.1823 15.7311 17.3864 13.9755 19.9849 13.9755C21.4524 13.9755 22.767 14.4816 23.8039 15.4713L26.6653 12.6057C24.936 10.9908 22.6786 10 19.9849 10C16.0832 10 12.705 12.2414 11.0618 15.5076C10.383 16.8592 10 18.3834 10 19.9994C10 21.6155 10.383 23.1396 11.0618 24.4913C12.705 27.7597 16.0832 30 19.9849 30C22.6797 30 24.9485 29.1137 26.6018 27.5861C28.4887 25.8452 29.5732 23.2702 29.5732 20.2275C29.5732 19.5182 29.5131 18.835 29.3987 18.1825V18.1814Z" fill="#E94FFF"/>
		</mask>
		<g mask="url(#mask0_{uid})">
		<g filter="url(#filter0_f_{uid})">
		<g clip-path="url(#paint0_angular_{uid}_clip_path)"><g transform="matrix(0.00804129 -0.00805186 0.00804128 0.00805186 19.6819 19.7927)"><foreignObject x="-2105.64" y="-2105.64" width="4211.29" height="4211.29"><div style="background:conic-gradient(from 90deg,rgba(255, 70, 65, 1) 0deg,rgba(255, 70, 65, 1) 4.14555deg,rgba(49, 134, 255, 1) 39.154deg,rgba(49, 134, 255, 1) 72.0044deg,rgba(0, 165, 183, 1) 96.7463deg,rgba(14, 188, 95, 1) 120.897deg,rgba(14, 188, 95, 1) 154.722deg,rgba(108, 196, 0, 1) 179.136deg,rgba(255, 204, 0, 1) 203.588deg,rgba(255, 211, 20, 1) 226.915deg,rgba(255, 204, 0, 1) 251.688deg,rgba(255, 106, 43, 1) 273.129deg,rgba(253, 70, 65, 1) 289.305deg,rgba(255, 70, 65, 1) 359.593deg,rgba(255, 70, 65, 1) 360deg);height:100%;width:100%;opacity:1"></div></foreignObject></g></g><path d="M7.25922 19.7927C7.25922 12.6759 13.0209 6.90668 20.1283 6.90668C27.2357 6.90668 32.9973 12.6759 32.9973 19.7927C32.9973 26.9094 27.2357 32.6786 20.1283 32.6786C13.0209 32.6786 7.25921 26.9094 7.25922 19.7927Z"/>
		</g>
		<g filter="url(#filter1_f_{uid})">
		<ellipse cx="20.0496" cy="20.2413" rx="5.39634" ry="2.83537" transform="rotate(24.4473 20.0496 20.2413)" fill="#3186FF"/>
		</g>
		<g filter="url(#filter2_f_{uid})">
		<ellipse cx="33.3538" cy="18.2155" rx="7.43918" ry="3.09357" fill="#3186FF"/>
		</g>
		<g filter="url(#filter3_f_{uid})">
		<ellipse cx="25.2744" cy="16.2195" rx="7.40854" ry="2.37805" fill="#FF4641"/>
		</g>
		<g filter="url(#filter4_f_{uid})">
		<ellipse cx="29.5427" cy="12.9268" rx="7.40854" ry="2.37805" fill="#FF5B8B"/>
		</g>
		<g filter="url(#filter5_f_{uid})">
		<ellipse cx="24.4817" cy="19.878" rx="8.5061" ry="3.10976" fill="#3186FF"/>
		</g>
		<g filter="url(#filter6_f_{uid})">
		<ellipse cx="25.1842" cy="14.0197" rx="4.53882" ry="2.37805" transform="rotate(-28.6599 25.1842 14.0197)" fill="#FF4641"/>
		</g>
		</g>
		<defs>
		<filter id="filter0_f_{uid}" x="5.25922" y="4.90668" width="29.7381" height="29.772" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{uid}"/>
		</filter>
		<clipPath id="paint0_angular_{uid}_clip_path"><path d="M7.25922 19.7927C7.25922 12.6759 13.0209 6.90668 20.1283 6.90668C27.2357 6.90668 32.9973 12.6759 32.9973 19.7927C32.9973 26.9094 27.2357 32.6786 20.1283 32.6786C13.0209 32.6786 7.25921 26.9094 7.25922 19.7927Z"/></clipPath><filter id="filter1_f_{uid}" x="12.9977" y="14.828" width="14.1038" height="10.8265" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{uid}"/>
		</filter>
		<filter id="filter2_f_{uid}" x="23.9146" y="13.1219" width="18.8784" height="10.1871" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{uid}"/>
		</filter>
		<filter id="filter3_f_{uid}" x="15.8659" y="11.8415" width="18.8171" height="8.7561" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{uid}"/>
		</filter>
		<filter id="filter4_f_{uid}" x="20.1341" y="8.54878" width="18.8171" height="8.7561" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{uid}"/>
		</filter>
		<filter id="filter5_f_{uid}" x="13.9756" y="14.7683" width="21.0122" height="10.2195" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{uid}"/>
		</filter>
		<filter id="filter6_f_{uid}" x="19.0404" y="9.00419" width="12.2878" height="10.0309" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
		<feFlood flood-opacity="0" result="BackgroundImageFix"/>
		<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
		<feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur_{uid}"/>
		</filter>
		</defs>
	</svg>
	{#if loading}<span class="spinner" aria-hidden="true"></span>{/if}
	{#if !iconOnly}<span class="label">{label}</span>{/if}
{/snippet}

{#if asLink}
	<a class={cls} {style} data-theme={theme} data-shape={shape} data-provider={provider} data-icon-only={iconOnly} {...nameAttrs} {...anchorRest} onclick={onclick as HTMLAnchorAttributes['onclick']} {href} {rel}>
		{@render content()}
	</a>
{:else}
	<button class={cls} {style} data-theme={theme} data-shape={shape} data-provider={provider} data-icon-only={iconOnly} {...nameAttrs} {type} disabled={disabled || loading} aria-busy={loading || undefined} {...buttonRest} onclick={onclick as HTMLButtonAttributes['onclick']}>
		{@render content()}
	</button>
{/if}

<style>
	/* Google's sign-in button: 40px tall, 12px before the 20px logo, 10px after it, 12px after the text, Roboto Medium 14/20. */
	.tr-pb {
		position: relative;
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		height: 40px;
		min-width: 40px;
		padding: 0 12px;
		border: var(--pb-bw, 1px) solid var(--pb-stroke);
		border-radius: 4px;
		background: var(--pb-fill);
		color: var(--pb-text);
		/* Roboto is not bundled: the app loads Roboto Medium (500), or the stack falls back. */
		font: 500 14px / 20px Roboto, 'Helvetica Neue', Arial, var(--tr-font-sans);
		text-decoration: none;
		white-space: nowrap;
		cursor: pointer;
		user-select: none;
		-webkit-tap-highlight-color: transparent;
	}
	/* the 1px inside stroke sits within the 12px padding, so the logo stays 12px from the edge */
	.tr-pb:not([data-icon-only='true']) { padding: 0 calc(12px - var(--pb-bw, 1px)); }
	.tr-pb[data-shape='pill'] { border-radius: 20px; }
	.tr-pb[data-icon-only='true'] { width: 40px; padding: 0; }
	.tr-pb[data-icon-only='true'][data-shape='pill'] { border-radius: 50%; }
	.tr-pb:hover:not(:disabled) { box-shadow: inset 0 0 0 100px color-mix(in srgb, var(--pb-text) 8%, transparent); }
	.tr-pb:active:not(:disabled) { box-shadow: inset 0 0 0 100px color-mix(in srgb, var(--pb-text) 12%, transparent); }
	.tr-pb:focus-visible:not(:disabled) { outline: none; box-shadow: var(--tr-focus-ring); }
	/* disabled dims the text and the outline only; the logo is never recoloured */
	.tr-pb:disabled { cursor: not-allowed; color: color-mix(in srgb, var(--pb-text) 38%, transparent); border-color: color-mix(in srgb, var(--pb-stroke) 38%, transparent); }
	.tr-pb:disabled[aria-busy='true'] { cursor: progress; }
	.logo { flex: none; display: block; }
	.label { display: block; }
	.spinner {
		flex: none; width: 14px; height: 14px; border-radius: 50%;
		border: 2px solid var(--pb-text); border-right-color: transparent;
		animation: tr-pb-spin 0.7s linear infinite;
	}
	.tr-pb[data-icon-only='true'] .spinner { position: absolute; right: 3px; bottom: 3px; width: 8px; height: 8px; border-width: 1.5px; }
	@keyframes tr-pb-spin { to { transform: rotate(360deg); } }
</style>
