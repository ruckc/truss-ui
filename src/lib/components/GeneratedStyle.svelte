<script lang="ts">
	import { cspNonce } from '../csp.js';

	/** @internal A generated `<style>` element that carries the CSP nonce (see `configureCsp`). */
	let { css }: { css: string } = $props();
	const nonce = cspNonce();
</script>

<svelte:element this={'style'} {nonce}>{css}</svelte:element>
