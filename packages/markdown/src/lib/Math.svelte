<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { texToMathML } from './tex.js';
	import MathNode from './MathNode.svelte';
	import { MATH_DEFAULTS, type MathLabels } from './context.js';
	import { useLabels } from './labels.js';
	import { scrollFocus } from './scrollfocus.js';

	let {
		tex,
		display = false,
		label,
		labels,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLSpanElement>, 'children' | 'class'> & {
		/** The TeX source, without delimiters: `v = v_0 + at`. Converted with Temml to native MathML on the server and in the browser; nothing is injected as HTML and no `style` attribute is written. TeX that does not parse shows its source in an error state instead of throwing. */
		tex: string;
		/** Display (block) math: its own line in display style, scrolling sideways when wider than its column (a keyboard-focusable region while it does). Inline by default. */
		display?: boolean;
		/** Overrides the accessible name of the formula. By default a screen reader reads the MathML itself. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<MathLabels>;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<span>`. `class` is added to it. */
		class?: string;
	} = $props();

	const L = useLabels('Math', MATH_DEFAULTS, () => labels);
	const out = $derived(texToMathML(tex, display));
</script>

<!-- dir="ltr": a formula reads left to right on a right-to-left page too (the span isolates it from the surrounding text) -->
{#if out.tree}
	<span {...rest} class={['math', display && 'block', klass]} dir="ltr" {@attach display && scrollFocus(() => ({ label: label || L.equation }))}><MathNode node={label ? { ...out.tree, attrs: { ...out.tree.attrs, 'aria-label': label } } : out.tree} /></span>
{:else}
	<span {...rest} class={['math', 'error', display && 'block', klass]} dir="ltr" title={out.error}><span class="tr-visually-hidden">{L.invalid + " "}</span><code>{tex}</code></span>
{/if}

<style>
	/* the parts of Temml's stylesheet that native MathML needs, scoped to this component: system math fonts (no web font is shipped) */
	.math :global(math) { font-family: 'Cambria Math', 'STIX Two Math', 'Noto Sans Math', math; font-style: normal; font-weight: normal; line-height: normal; letter-spacing: normal; text-indent: 0; text-transform: none; direction: ltr; }
	.math :global(math *) { border-color: currentColor; }
	/* \rule is black in Temml's output: follow the text colour so it shows on a dark theme */
	.math :global(mspace[mathbackground='black']) { background-color: currentColor; }
	.math :global(.tml-right) { text-align: right; }
	.math :global(.tml-left) { text-align: left; }
	.math :global(mtable.tml-jot > mtr > mtd) { padding-top: 0.7ex; padding-bottom: 0.7ex; }
	.math :global(mtable.tml-small mtd) { padding-top: 0.35ex; padding-bottom: 0.35ex; }
	.math :global(.tml-sml-pad) { padding-left: 0.05em; }
	.math :global(.tml-med-pad) { padding-left: 0.1em; }
	.math :global(.tml-lrg-pad) { padding-left: 0.15em; }
	/* \cancel, \overline, \underline and \fbox: MathML Core has no menclose notations, so Chromium draws them with CSS (Firefox natively) */
	@supports (not (-moz-appearance: none)) {
		.math :global(menclose) { position: relative; padding: 0.5ex 0; }
		.math :global(.tml-cancel) { display: inline-block; position: absolute; left: 0.5px; bottom: 0; width: 100%; height: 100%; background-color: currentColor; }
		.math :global(.upstrike) { clip-path: polygon(0.05em 100%, 0em calc(100% - 0.05em), calc(100% - 0.05em) 0em, 100% 0.05em); }
		.math :global(.downstrike) { clip-path: polygon(0em 0.05em, 0.05em 0em, 100% calc(100% - 0.05em), calc(100% - 0.05em) 100%); }
		.math :global(.sout) { clip-path: polygon(0em calc(55% + 0.0333em), 0em calc(55% - 0.0333em), 100% calc(55% - 0.0333em), 100% calc(55% + 0.0333em)); }
		.math :global(.tml-overline) { padding: 0.1em 0 0 0; border-top: 0.065em solid; }
		.math :global(.tml-underline) { padding: 0 0 0.1em 0; border-bottom: 0.065em solid; }
		.math :global(.tml-fbox) { padding: 3pt; border: 1px solid; }
	}
	.block { display: block; max-width: 100%; overflow-x: auto; overflow-y: hidden; padding: 0.25em 0; }
	.block:focus-visible { outline: none; box-shadow: var(--tr-focus-ring-inset); }
	.error code { padding: 0.1em 0.35em; border-radius: var(--tr-radius-sm); background: var(--tr-surface-container-high); color: var(--tr-danger); font-family: var(--tr-font-mono); font-size: 0.9em; text-decoration: wavy underline var(--tr-danger); text-decoration-skip-ink: none; text-underline-offset: 3px; white-space: pre-wrap; overflow-wrap: anywhere; }
	.block.error { overflow: visible; text-align: center; }
</style>
