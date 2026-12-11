<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { texToMathML } from './tex.js';
	import MathNode from './MathNode.svelte';
	import { MATH_DEFAULTS, use, type MathLabels } from './context.js';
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
		/** The TeX source, without delimiters: `v = v_0 + at`. Converted with Temml to native MathML on the server and in the browser; nothing is injected as HTML and no `style` attribute is written. TeX that does not parse shows its source in an error state instead of throwing. Lengths stop at about 30em and the formula is clipped to its box, so it cannot paint over the page. */
		tex: string;
		/** Display (block) math: its own line in display style, scrolling sideways when wider than its column (a keyboard-focusable region named by `labels.equation` while it does). Inline by default. */
		display?: boolean;
		/** Overrides the accessible name of the formula (set on its `<math>`). By default a screen reader reads the MathML itself. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<MathLabels>;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<span>`. `class` is added to it. */
		class?: string;
	} = $props();

	const L = useLabels('Math', MATH_DEFAULTS, () => labels);
	const out = $derived(texToMathML(tex, display));
	// automatic equation numbers count within a Markdown message (its root resets them) or, outside Markdown, within this formula
	const counts = !use();
</script>

<!-- dir="ltr": a formula reads left to right on a right-to-left page too (the span isolates it from the surrounding text) -->
{#if out.tree}
	<span {...rest} class={['math', display && 'block', counts && 'eqn-root', klass]} dir="ltr" {@attach display && scrollFocus(() => ({ label: L.equation }))}><MathNode node={label ? { ...out.tree, attrs: { ...out.tree.attrs, 'aria-label': label } } : out.tree} /></span>
{:else}
	<span {...rest} class={['math', 'error', display && 'block', klass]} dir="ltr" title={out.error}><span class="tr-visually-hidden">{L.invalid + ' '}</span><code>{tex}</code></span>
{/if}

<style>
	/* the parts of Temml's stylesheet that native MathML needs, scoped to this component: system math fonts (no web font is shipped) */
	.math :global(math) { font-family: 'Cambria Math', 'STIX Two Math', 'Noto Sans Math', math; font-style: normal; font-weight: normal; line-height: normal; letter-spacing: normal; text-indent: 0; text-transform: none; direction: ltr; }
	.math :global(math *) { border-color: currentColor; }
	/* \rule is black in Temml's output: follow the text colour so it shows on a dark theme */
	.math :global(mspace[mathbackground='black']) { background-color: currentColor; }
	.math :global(mtable.tml-jot > mtr > mtd) { padding-top: 0.7ex; padding-bottom: 0.7ex; }
	.math :global(mtable.tml-small mtd) { padding-top: 0.35ex; padding-bottom: 0.35ex; }
	.math :global(.tml-sml-pad) { padding-left: 0.05em; }
	.math :global(.tml-med-pad) { padding-left: 0.1em; }
	.math :global(.tml-lrg-pad) { padding-left: 0.15em; }
	/* automatic numbers of equation, align and gather: from (1) in each Markdown message (Markdown resets the counter) or each standalone formula */
	.eqn-root { counter-reset: tr-math-eqn; }
	.math :global(mtext.tml-eqn)::before { counter-increment: tr-math-eqn; content: '(' counter(tr-math-eqn) ')'; }
	/* \cancel, \sout, \fbox (menclose, drawn as an mrow: MathML Core has no notations), \overline and \underline: CSS in every engine */
	.math :global(.menclose) { position: relative; padding: 0.5ex 0; }
	.math :global(.tml-cancel) { display: inline-block; position: absolute; left: 0.5px; bottom: 0; width: 100%; height: 100%; background-color: currentColor; }
	.math :global(.upstrike) { clip-path: polygon(0.05em 100%, 0em calc(100% - 0.05em), calc(100% - 0.05em) 0em, 100% 0.05em); }
	.math :global(.downstrike) { clip-path: polygon(0em 0.05em, 0.05em 0em, 100% calc(100% - 0.05em), calc(100% - 0.05em) 100%); }
	.math :global(.sout) { clip-path: polygon(0em calc(55% + 0.0333em), 0em calc(55% - 0.0333em), 100% calc(55% - 0.0333em), 100% calc(55% + 0.0333em)); }
	.math :global(.tml-xcancel) { clip-path: polygon(0.05em 0em, 0em 0.05em, calc(50% - 0.05em) 50%, 0em calc(100% - 0.05em), 0.05em 100%, 50% calc(50% + 0.05em), calc(100% - 0.05em) 100%, 100% calc(100% - 0.05em), calc(50% + 0.05em) 50%, 100% 0.05em, calc(100% - 0.05em) 0%, 50% calc(50% - 0.05em)); }
	.math :global(.tml-fbox) { padding: 3pt; border: 1px solid; }
	.math :global(.tml-overline) { padding: 0.1em 0 0 0; border-top: 0.065em solid; }
	.math :global(.tml-underline) { padding: 0 0 0.1em 0; border-bottom: 0.065em solid; }
	/* the border draws the line, in every engine: the stretchy rule stays for screen readers but is not painted twice */
	.math :global(:is(.tml-overline, .tml-underline) > mo:last-child) { color: transparent; }
	/* Temml's fixed style declarations, as classes (mathml.ts FIXED): shorthands first, so a longhand on the same element wins */
	.math :global(.tml-s-padding-0) { padding: 0; }
	.math :global(.tml-s-padding-3pt) { padding: 3pt; }
	.math :global(.tml-s-padding-0-3em) { padding: 0.3em; }
	.math :global(.tml-s-padding-0-5ex-0-1em-0-0) { padding: 0.5ex 0.1em 0 0; }
	.math :global(.tml-s-border-1px-solid) { border: 1px solid; }
	.math :global(.tml-s-border-left-0-06em-solid) { border-left: 0.06em solid; }
	.math :global(.tml-s-border-left-0-06em-dashed) { border-left: 0.06em dashed; }
	.math :global(.tml-s-border-left-0-15em-double) { border-left: 0.15em double; }
	.math :global(.tml-s-border-right-0-06em-solid) { border-right: 0.06em solid; }
	.math :global(.tml-s-border-right-0-06em-dashed) { border-right: 0.06em dashed; }
	.math :global(.tml-s-border-right-0-15em-double) { border-right: 0.15em double; }
	.math :global(.tml-s-border-top-0-06em-solid) { border-top: 0.06em solid; }
	.math :global(.tml-s-border-top-0-06em-dashed) { border-top: 0.06em dashed; }
	.math :global(.tml-s-border-top-0-15em-double) { border-top: 0.15em double; }
	.math :global(.tml-s-border-bottom-0-06em-solid) { border-bottom: 0.06em solid; }
	.math :global(.tml-s-border-bottom-0-06em-dashed) { border-bottom: 0.06em dashed; }
	.math :global(.tml-s-border-bottom-0-15em-double) { border-bottom: 0.15em double; }
	.math :global(.tml-s-padding-left-0em) { padding-left: 0em; }
	.math :global(.tml-s-padding-left-0-0400em) { padding-left: 0.0400em; }
	.math :global(.tml-s-padding-left-0-1389em) { padding-left: 0.1389em; }
	.math :global(.tml-s-padding-left-0-25em) { padding-left: 0.25em; }
	.math :global(.tml-s-padding-left-0-4em) { padding-left: 0.4em; }
	.math :global(.tml-s-padding-left-1em) { padding-left: 1em; }
	.math :global(.tml-s-padding-left-0pt) { padding-left: 0pt; }
	.math :global(.tml-s-padding-left-5-9776pt) { padding-left: 5.9776pt; }
	.math :global(.tml-s-padding-right-0em) { padding-right: 0em; }
	.math :global(.tml-s-padding-right-0-0400em) { padding-right: 0.0400em; }
	.math :global(.tml-s-padding-right-0-1389em) { padding-right: 0.1389em; }
	.math :global(.tml-s-padding-right-0-25em) { padding-right: 0.25em; }
	.math :global(.tml-s-padding-right-0-4em) { padding-right: 0.4em; }
	.math :global(.tml-s-padding-right-1em) { padding-right: 1em; }
	.math :global(.tml-s-padding-right-0pt) { padding-right: 0pt; }
	.math :global(.tml-s-padding-right-5-9776pt) { padding-right: 5.9776pt; }
	.math :global(.tml-s-padding-right-0-2em) { padding-right: 0.2em; }
	.math :global(.tml-s-padding-top-0) { padding-top: 0; }
	.math :global(.tml-s-padding-bottom-0) { padding-bottom: 0; }
	.math :global(.tml-s-width-100) { width: 100%; }
	.math :global(.tml-s-width-90) { width: 90%; }
	.math :global(.tml-s-width-50) { width: 50%; }
	.math :global(.tml-s-width-7-5) { width: 7.5%; }
	.math :global(.tml-s-height-1em) { height: 1em; }
	.math :global(.tml-s-text-align-left) { text-align: left; }
	.math :global(.tml-s-math-depth-0) { math-depth: 0; }
	.math :global(.tml-s-math-depth-2) { math-depth: 2; }
	.math :global(.tml-s-font-weight-bold) { font-weight: bold; }
	.math :global(.tml-s-font-weight-normal) { font-weight: normal; }
	.math :global(.tml-s-position-absolute) { position: absolute; }
	.math :global(.tml-s-position-relative) { position: relative; }
	.math :global(.tml-s-left-0-1em) { left: 0.1em; }
	.math :global(.tml-s-right-0) { right: 0; }
	.math :global(.tml-s-bottom-0) { bottom: 0; }
	.math :global(.tml-s-display-flex) { display: flex; }
	.math :global(.tml-s-justify-content-center) { justify-content: center; }
	.math :global(.tml-s-transform-scaleX-1) { transform: scaleX(-1); }
	.math :global(.tml-s-white-space-pre-line) { white-space: pre-line; }
	/* cell alignment (aligned, cases, array): a MathML cell in Chromium follows only the -webkit- keywords, which Firefox and WebKit read too */
	.math :global(.tml-right) { text-align: right; text-align: -webkit-right; }
	.math :global(:is(.tml-left, .tml-s-text-align-left)) { text-align: left; text-align: -webkit-left; }
	/* clipped to its box (plus a little room for ink), so a formula cannot paint over the page */
	/* inline: as wide as the formula (a wide one runs past the line rather than being cut); the padding, taken back by the margin, is
	   room for ink (an integral, a hat) where overflow-clip-margin is not supported */
	.math:not(.error) { display: inline-block; overflow: clip; overflow-clip-margin: 0.25em; }
	.math:not(.error, .block) { padding: 0.2em 0.1em; margin: -0.2em -0.1em; }
	.math.block { display: block; overflow-x: auto; overflow-y: hidden; padding: 0.25em 0; }
	.block:focus-visible { outline: none; box-shadow: var(--tr-focus-ring-inset); }
	.error code { padding: 0.1em 0.35em; border-radius: var(--tr-radius-sm); background: var(--tr-surface-container-high); color: var(--tr-danger); font-family: var(--tr-font-mono); font-size: 0.9em; text-decoration: wavy underline var(--tr-danger); text-decoration-skip-ink: none; text-underline-offset: 3px; white-space: pre-wrap; overflow-wrap: anywhere; }
	.block.error { display: block; overflow: visible; text-align: center; }
</style>
