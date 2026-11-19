<script lang="ts">
	import { ShowMore } from '@ruckc/truss-ui';

	const bio = 'Ada writes compilers by day and restores analogue synthesisers by night. '.repeat(6);
	const code = `<ShowMore lines={3} text={bio} />

<ShowMore lines={2} bind:expanded moreLabel="Read more" lessLabel="Read less">
  <p>Any inline content, clamped to two lines.</p>
</ShowMore>`;
</script>

<h2>Recipe: a clamped description</h2>
<p>
	The text is cut at <code>lines</code> lines. The toggle appears only when something is actually cut off (it is measured after mount and again when the width changes, so the server markup shows the clamped text with no toggle).
	It is a button with <code>aria-expanded</code> and <code>aria-controls</code>; <code>bind:expanded</code> exposes the state. Give it text with <code>text</code> or content with the default snippet.
</p>
<div class="demo">
	<ShowMore lines={2} text={bio} />
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); max-width: 380px; }
</style>
