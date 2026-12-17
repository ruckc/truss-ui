<script lang="ts">
	import { cspNonce } from '../csp.js';

	let {
		css
	}: {
		/**
		 * The stylesheet text, selectors and all (it is not scoped). Nothing renders while it is empty, and it may change.
		 * It is inserted as written: check any value that comes from a user or a server before you put it in (a colour against a pattern,
		 * for example), or it can restyle the whole page. It cannot end the `<style>` element.
		 */
		css: string;
	} = $props();
	const nonce = cspNonce();
	// Svelte's server render escapes the text (`&` becomes `&amp;`), which a browser does not undo inside <style>: nesting (`&:hover`) and range
	// queries (`width < 600px`) would break until hydration. Such css is written raw on the server, except for `</style`. Hydration then replaces
	// the element (an {#if} that differs from the server render is replaced quietly), in the same pass, with the same rules.
	const server = typeof window === 'undefined';
	const html = () => {
		const attr = nonce ? ' nonce="' + nonce.replaceAll('&', '&amp;').replaceAll('"', '&quot;') + '"' : '';
		const text = css.replace(/<\/(?=style)/gi, '<\\/');
		return '<style' + attr + '>' + text + '</' + 'style>';
	};
</script>

{#if server && /[&<]/.test(css)}{@html html()}{:else if css}<svelte:element this={'style'} {nonce}>{css}</svelte:element>{/if}
