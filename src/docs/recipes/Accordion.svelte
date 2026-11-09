<script lang="ts">
	import { Accordion } from '@ruckc/truss-ui';

	let open = $state<string[]>(['q1']);
	let last = $state('');
	const faq = [
		{ id: 'q1', title: 'Can it tell me if my piano needs tuning, and how often should I check?' },
		{ id: 'q2', title: 'Does it work offline?' }
	];

	const nativeCode = `<Accordion native items={faq} bind:open ontoggle={(id, isOpen) => track(id, isOpen)}>
  {#snippet body(id)}...{/snippet}
</Accordion>`;
	const titleCode = `<Accordion native items={faq}>
  {#snippet title(id)}<code>{id}</code> question{/snippet}
  {#snippet body(id)}...{/snippet}
</Accordion>`;
</script>

<h2>Recipe: native mode for prerendered pages</h2>
<p>
	<code>native</code> renders each item as <code>&lt;details&gt;&lt;summary&gt;</code> with the same look. Items listed in <code>open</code> carry the
	<code>open</code> attribute in the server markup, so answers open before hydration and without JavaScript, and browser find-in-page expands a closed item that contains a
	match. <code>bind:open</code> and <code>ontoggle(id, open)</code> stay in sync with the native toggle event. Without <code>multiple</code> the items share a
	<code>name</code> (set one with <code>name</code>, or a unique one is generated), so the browser keeps a single item open.
</p>
<div class="demo">
	<Accordion native items={faq} bind:open ontoggle={(id, o) => (last = `${id} ${o ? 'opened' : 'closed'}`)}>
		{#snippet body(id)}<p style="margin:0">Answer for {id}.</p>{/snippet}
	</Accordion>
	<p>Open: <code>{open.join(', ') || 'none'}</code> · last toggle: <code>{last || 'none'}</code></p>
</div>
<pre><code>{nativeCode}</code></pre>

<h2>Recipe: rich titles</h2>
<p>The optional <code>title</code> snippet receives the item id and replaces the <code>title</code> string, in both modes. Titles wrap and the header grows with them.</p>
<div class="demo">
	<Accordion native items={faq}>
		{#snippet title(id)}<code>{id}</code> {faq.find((f) => f.id === id)?.title}{/snippet}
		{#snippet body(id)}<p style="margin:0">Answer for {id}.</p>{/snippet}
	</Accordion>
</div>
<pre><code>{titleCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
