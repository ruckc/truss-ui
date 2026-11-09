<script lang="ts">
	// Test-only page (see tests/image-navbar-first-paint.spec.ts): a server-rendered Navbar with collapseBelow and an Image with a
	// custom <picture>, so the specs can look at the first paint with and without JavaScript.
	import { onMount } from 'svelte';
	import { Image, Navbar } from '#lib';

	const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';
	onMount(() => (document.documentElement.dataset.hydrated = 'true'));
</script>

<Navbar collapseBelow={700} data-testid="bar">
	{#snippet brand()}Acme{/snippet}
	{#snippet menu()}
		<nav aria-label="Site"><a href="#alpha">Alpha</a> <a href="#beta">Beta</a></nav>
	{/snippet}
</Navbar>
<main style="width: 240px">
	<Image ratio="1 / 1" fit="contain" position="top" data-testid="pic-frame">
		<picture><source srcset={PIXEL} type="image/gif" /><img alt="Shot" src={PIXEL} /></picture>
	</Image>
</main>
