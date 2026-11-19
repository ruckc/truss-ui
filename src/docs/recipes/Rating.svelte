<script lang="ts">
	import { Rating } from '@ruckc/truss-ui';

	let stars = $state(3);
	let half = $state(2.5);

	const input = `<Rating bind:value={stars} label="Your rating" />
<Rating half bind:value={score} label="Quality" onchange={(v) => save(v)} />`;
	const display = `<!-- an average, drawn exactly (4.3 fills 30% of the fifth star); a role="img" named "Rating: 4.3 of 5" -->
<Rating readonly value={4.3} label="Average rating" />`;
</script>

<h2>Recipe: choosing a rating</h2>
<p>
	Interactive, the stars are one <code>role="slider"</code>, so a screen reader announces "3 of 5" and the arrow keys, <kbd>Page Up</kbd>/<kbd>Page Down</kbd>,
	<kbd>Home</kbd> (clear) and <kbd>End</kbd> change it. Click a star, or its left half with <code>half</code>; clicking the current value again clears it unless
	<code>clearable={'{false}'}</code>. The pointer previews the value while it hovers.
</p>
<div class="demo">
	<Rating bind:value={stars} label="Your rating" />
	<Rating half bind:value={half} label="Quality" />
	<p>Value: <code>{stars}</code> and <code>{half}</code></p>
</div>
<pre><code>{input}</code></pre>

<h2>Recipe: showing an average</h2>
<p><code>readonly</code> drops the slider semantics for an image with the value in its name, and shows fractions exactly.</p>
<div class="demo"><Rating readonly value={4.3} label="Average rating" /></div>
<pre><code>{display}</code></pre>
