<svelte:options namespace="mathml" />

<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import type { MathTree } from './mathml.js';
	import MathNode from './MathNode.svelte';

	// A dynamic `xmlns` is what makes Svelte create MathML elements in the browser (`namespace="mathml"` alone creates them in the SVG namespace).
	// It is left out on the server, where the HTML parser puts everything inside <math> in the MathML namespace anyway.
	const MATHML = typeof document === 'undefined' ? undefined : 'http://www.w3.org/1998/Math/MathML';
	/** One MathML element and its subtree, drawn as MathML-namespaced Svelte elements (no HTML string). Recursion is through the component, not a snippet. */
	let { node }: { node: MathTree } = $props();

	/**
	 * The declarations Temml put in a `style` attribute that no class draws, set through the CSSOM (allowed by a CSP without 'unsafe-inline',
	 * #251). Always attached, so when the formula changes (`\boxed{x}` to `x`) the cleanup takes the old declarations away.
	 */
	const cssText =
		(text: string): Attachment<Element> =>
		(el) => {
			if (text) (el as MathMLElement).style.cssText = text;
			return () => el.removeAttribute('style');
		};
</script>

<svelte:element this={node.tag} xmlns={MATHML} {...node.attrs} {@attach cssText(node.css)}>{#each node.children as c}{#if typeof c === 'string'}{c}{:else}<MathNode node={c} />{/if}{/each}</svelte:element>
