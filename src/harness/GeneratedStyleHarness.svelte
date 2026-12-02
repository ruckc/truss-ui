<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { configureCsp, resetCsp, setCspNonce } from '#lib/csp.js';
	import Core from '#lib/components/GeneratedStyle.svelte';
	import Charts from '../../packages/charts/src/lib/GeneratedStyle.svelte';
	import Code from '../../packages/code/src/lib/GeneratedStyle.svelte';
	import Graph from '../../packages/graph/src/lib/GeneratedStyle.svelte';
	import Map from '../../packages/map/src/lib/GeneratedStyle.svelte';

	/**
	 * Mounts one package's `GeneratedStyle` (the nonced `<style>` every generated rule goes through) directly, so its nonce lookup runs in the
	 * browser: `nonce` provides it through the component context (`setCspNonce`), `ambient` through `configureCsp`; otherwise the
	 * `<meta name|property="csp-nonce">` in `<head>` (if any) is used.
	 */
	let { pkg = 'core', css = '', nonce, ambient }: { pkg?: 'core' | 'charts' | 'code' | 'graph' | 'map'; css?: string; nonce?: string; ambient?: string } = $props();
	// the package, and where the nonce comes from, are fixed at mount (like the nonce lookup itself)
	const init = untrack(() => ({ pkg, nonce, ambient }));
	const Gen = { core: Core, charts: Charts, code: Code, graph: Graph, map: Map }[init.pkg];
	if (init.nonce) setCspNonce(init.nonce);
	if (init.ambient) configureCsp({ nonce: init.ambient });
	onDestroy(() => { if (init.ambient) resetCsp(); });
</script>

<div class="gen-style" data-pkg={init.pkg}><Gen {css} /></div>
