<script lang="ts">
	import { Button, Card, Grid } from '@ruckc/truss-ui';

	const code = `<Card href="/projects/truss">
  {#snippet media()}<img src="/truss.png" alt="" />{/snippet}
  {#snippet header()}Truss UI{/snippet}
  A design system for dense interfaces.
  {#snippet actions()}
    <Button size="sm" variant="tonal" href="https://example.com/source">Source</Button>
    <Button size="sm" variant="minimal" onclick={share}>Share</Button>
  {/snippet}
</Card>`;
	const mediaOnly = `<Card padding="none" elevation={0}>
  {#snippet media()}<img src="/project.png" alt="Project screenshot" />{/snippet}
</Card>`;
	const ownSpacing = `<Card padding="none">
  {#snippet media()}<img src="/project.png" alt="" />{/snippet}
  <div class="intro">Body content that sets its own spacing.</div>
</Card>`;
	const shot = `<Grid min="14rem">
  {#each projects as p}
    <Card href={p.url}>…</Card>   <!-- footers line up, whatever the body length -->
  {/each}
</Grid>`;
	const placeholderCode = `<Card padding="none" mediaPlaceholder>
  {#snippet header()}No image yet{/snippet}
</Card>
<Card mediaPlaceholder="cart" mediaAspect="4 / 3">…</Card>`;
</script>

<h2>Recipe: a link card with actions</h2>
<p>
	With <code>href</code> the whole card is clickable, yet a card often needs its own buttons or links. A link or button cannot nest inside another link, so
	the card is a <code>div</code> and the <code>href</code> link holds the media, header and body. Its <code>::after</code> stretches over the card, and
	anything in <code>footer</code> or <code>actions</code> sits above that layer: it stays focusable, clickable and valid HTML. Link attributes
	(<code>target</code>, <code>rel</code>, <code>aria-label</code>) go to the link; <code>class</code>, <code>id</code> and the rest go to the card.
</p>
<div class="demo">
	<div class="cell">
		<Card href="https://example.com/truss" target="_blank" rel="noopener">
			{#snippet media()}<div class="ph"></div>{/snippet}
			{#snippet header()}Truss UI{/snippet}
			A design system for dense interfaces.
			{#snippet actions()}<Button size="sm" variant="tonal">Source</Button><Button size="sm" variant="minimal">Share</Button>{/snippet}
		</Card>
	</div>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: media-only card</h2>
<p>
	With <code>padding="none"</code>, a <code>media</code> snippet and no children, the card is just the picture: it has no body element and no padding. Media <code>img</code>,
	<code>video</code>, <code>canvas</code> and <code>svg</code> render as full-width block elements, and the card's rounded corners clip them.
</p>
<div class="demo">
	<div class="cell">
		<Card padding="none" elevation={0}>
			{#snippet media()}<div class="ph"></div>{/snippet}
		</Card>
	</div>
</div>
<pre><code>{mediaOnly}</code></pre>

<h2>Recipe: media placeholder</h2>
<p>
	<code>mediaPlaceholder</code> reserves the media area with a tinted panel and a centred icon while there is no <code>media</code> (an image that has not loaded, a card
	without a picture). <code>true</code> uses the <code>image</code> icon, or pass an icon name. <code>mediaAspect</code> sets its ratio (default <code>16 / 9</code>).
	An <code>Icon</code> placed inside <code>media</code> keeps its own size; only <code>img</code>, <code>video</code>, <code>picture</code>, <code>canvas</code> and non-icon <code>svg</code> stretch.
</p>
<div class="demo pair">
	<div class="cell"><Card mediaPlaceholder>{#snippet header()}No image yet{/snippet}</Card></div>
	<div class="cell"><Card mediaPlaceholder="cart" mediaAspect="4 / 3">{#snippet header()}Cart, 4 / 3{/snippet}</Card></div>
</div>
<pre><code>{placeholderCode}</code></pre>

<h2>Recipe: body with its own spacing</h2>
<p><code>padding="none"</code> with children also removes the body padding, so content placed under the media sets its own spacing, as in this example.</p>
<div class="demo">
	<div class="cell">
		<Card padding="none">
			{#snippet media()}<div class="ph"></div>{/snippet}
			<div class="intro">Body content that sets its own spacing.</div>
		</Card>
	</div>
</div>
<pre><code>{ownSpacing}</code></pre>

<h2>Recipe: equal-height card grids</h2>
<p>The card is a flex column, so the body grows and <code>footer</code> / <code>actions</code> pin to the bottom edge. Put cards in a <code>Grid</code> and they line up.</p>
<div class="demo">
	<Grid min="11rem">
		<Card>{#snippet header()}Short{/snippet}One line.{#snippet actions()}<Button size="sm" variant="tonal">Open</Button>{/snippet}</Card>
		<Card>{#snippet header()}Longer{/snippet}Several lines of text that make this card taller than its neighbours in the same row, so the others stretch to match.{#snippet actions()}<Button size="sm" variant="tonal">Open</Button>{/snippet}</Card>
	</Grid>
</div>
<pre><code>{shot}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.cell { max-width: 18rem; }
	.pair { display: flex; flex-wrap: wrap; gap: 16px; }
	.ph { height: 96px; background: var(--tr-primary-container); }
	.intro { padding: 16px; }
</style>
