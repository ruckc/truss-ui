<script lang="ts">
	// Test-only page (see tests/image-navbar-first-paint.spec.ts): a server-rendered Navbar with collapseBelow and an Image with a
	// custom <picture>, so the specs can look at the first paint with and without JavaScript.
	import { onMount } from 'svelte';
	import { Accordion, Image, Navbar } from '#lib';

	const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';
	const faq = ['a', 'b', 'c', 'd'].map((id) => ({ id, title: `Item ${id}` }));
	let boundOpen = $state<string[]>([]);
	let exclOpen = $state<string[]>(['a']);
	let log = $state<string[]>([]);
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

<section data-testid="acc-bound"><Accordion native multiple bind:open={boundOpen} items={faq} ontoggle={(id, o) => (log = [...log, `${id}:${o}`])}>{#snippet body(id)}<p>Body {id}</p>{/snippet}</Accordion></section>
<p data-testid="acc-bound-val">{boundOpen.join(',')}</p>
<p data-testid="acc-log">{log.join(' ')}</p>
<section data-testid="acc-unbound"><Accordion native multiple items={faq}>{#snippet body(id)}<p>Body {id}</p>{/snippet}</Accordion></section>
<section data-testid="acc-excl"><Accordion native bind:open={exclOpen} items={faq}>{#snippet body(id)}<p>Body {id}</p>{/snippet}</Accordion></section>
<p data-testid="acc-excl-val">{exclOpen.join(',')}</p>
