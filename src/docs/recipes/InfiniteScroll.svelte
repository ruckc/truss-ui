<script lang="ts">
	import { InfiniteScroll } from '@ruckc/truss-ui';

	let n = $state(12);
	let box = $state<HTMLElement>();
	const hasMore = $derived(n < 60);
	async function more() {
		await new Promise((r) => setTimeout(r, 400));
		n += 12;
	}

	const code = `<div class="feed" bind:this={box} style="height: 16rem; overflow: auto">
  {#each posts as p (p.id)}<Post {p} />{/each}
  <InfiniteScroll root={box} {hasMore} onload={async () => { posts.push(...(await fetchPage(next))); }} />
</div>

<!-- no JavaScript: the button is a link to the next page -->
<InfiniteScroll href="?page=2" {hasMore} onload={loadNext} />`;
</script>

<h2>Recipe: a feed that loads as you scroll, and a button for everyone else</h2>
<p>
	Put <code>InfiniteScroll</code> after the last item. An <code>IntersectionObserver</code> watches a sentinel and calls <code>onload</code> when it nears the end of
	<code>root</code> (the scrolling element, or the viewport when omitted); <code>rootMargin</code> loads earlier. Return the promise and <code>loading</code> follows it; the observation restarts after each load, so
	a page that is still too short loads again. A throwing <code>onload</code> stops the loop and shows <strong>Try again</strong>.
</p>
<p>
	Scrolling is not available to everyone, so the <strong>Load more</strong> button is the fallback: the server renders it, it stays without <code>IntersectionObserver</code>, and <code>button="always"</code>
	keeps it for keyboard and switch users. With an <code>href</code> it is a link that works without JavaScript. A polite live region announces "Loading…", "More items loaded", the error and "No more items", because new rows
	arrive away from where a screen-reader user is reading. Inside a <code>VirtualList</code>, render it in the <code>footer</code> snippet with <code>root</code> set to the list's <code>scroller</code>.
</p>
<div class="demo">
	<div class="feed" bind:this={box}>
		<ul>{#each Array.from({ length: n }, (_, i) => i) as i (i)}<li>Post {i + 1}</li>{/each}</ul>
		<InfiniteScroll root={box} {hasMore} onload={more} />
	</div>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.feed { height: 14rem; overflow-y: auto; }
	.feed ul { margin: 0; padding: 0; list-style: none; }
	.feed li { padding: 10px 8px; border-bottom: 1px solid var(--tr-outline-variant); }
</style>
