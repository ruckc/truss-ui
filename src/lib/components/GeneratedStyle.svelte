<script lang="ts">
	import { cspNonce } from '../csp.js';

	let {
		css
	}: {
		/**
		 * The stylesheet text, selectors and all (it is not scoped). Nothing renders while it is empty, and it may change.
		 * It is inserted as written: check any value that comes from a user or a server before you put it in (`safeColor` for a colour,
		 * `isSafeCssValue` for anything else), or it can restyle the whole page. It cannot end the `<style>` element.
		 */
		css: string;
	} = $props();
	const nonce = cspNonce();
	// Svelte's server render escapes the text (`&` becomes `&amp;`), which a browser does not undo inside <style>: nesting (`&:hover`) and range
	// queries (`width < 600px`) would break until hydration. Such css is written as markup instead, except for `</style`: on the server and in the
	// browser alike, so hydration finds what the server wrote.
	const attr = nonce ? ' nonce="' + nonce.replaceAll('&', '&amp;').replaceAll('"', '&quot;') + '"' : '';
	const raw = $derived(/[&<]/.test(css) ? '<style' + attr + '>' + css.replace(/<\/(?=style)/gi, '<\\/') + '</' + 'style>' : undefined);
</script>

{#if raw}{@html raw}{:else if css}<svelte:element this={'style'} {nonce}>{css}</svelte:element>{/if}
