<script lang="ts">
	import tokens from '../../../../docs/tokens.json';
	const groups = [...new Set(tokens.map((t) => t.group))];
	const isColor = (v?: string) => !!v && /^#|^rgb/.test(v);
</script>

<svelte:head><title>Theming · Truss UI</title></svelte:head>

<h1>Theming</h1>
<p class="lede">Everything visual is a CSS custom property prefixed <code>--tr-</code>. Override any of them on <code>:root</code> (or on any element, to theme just that subtree) and every component follows.</p>

<h2>Change the brand colour</h2>
<p>Colours come in <em>roles</em> as Material 3 does: a strong colour, its text colour, a tonal container and the text on that container. Override the four to retheme primary:</p>
<pre><code>:root &#123;
  --tr-primary: #7c3aed;
  --tr-on-primary: #ffffff;
  --tr-primary-container: #ede9fe;
  --tr-on-primary-container: #2e1065;
&#125;

/* dark mode */
:root[data-theme='dark'] &#123;
  --tr-primary: #c4b5fd;
  --tr-on-primary: #2e1065;
  --tr-primary-container: #5b21b6;
  --tr-on-primary-container: #ede9fe;
&#125;</code></pre>
<p>If you follow the operating-system preference rather than <code>data-theme</code>, also set the dark values inside <code>@media (prefers-color-scheme: dark)</code>.</p>

<h2>Density and shape</h2>
<pre><code>:root &#123;
  --tr-control-h: 28px;      /* default control height (32px) */
  --tr-radius-sm: 2px;       /* square it up */
  --tr-radius-md: 4px;
&#125;</code></pre>
<p>Inside an <a href="/docs/input-group/">InputGroup</a>, the <code>size</code> prop sets <code>--tr-control-h</code> locally, which is how every field in the group stays the same height.</p>

<h2>Chart palette</h2>
<p>Charts use eight categorical series colours, <code>--trc-s1</code> … <code>--trc-s8</code>, in a fixed order that is never cycled. The default set is validated for colour-blind separation in both modes. Colour follows the <em>series</em>, not its rank, so hiding a series never repaints the others.</p>

<h2>Token reference</h2>
{#each groups as g (g)}
	<h3>{g}</h3>
	<table class="api">
		<thead><tr><th>Token</th><th>Light</th><th>Dark</th></tr></thead>
		<tbody>
			{#each tokens.filter((t) => t.group === g) as t (t.name)}
				<tr>
					<td><code>{t.name}</code></td>
					<td>{#if isColor(t.light)}<span class="sw" style:background={t.light}></span>{/if}<code>{t.light}</code></td>
					<td>{#if t.dark}{#if isColor(t.dark)}<span class="sw" style:background={t.dark}></span>{/if}<code>{t.dark}</code>{:else}<span class="same">same</span>{/if}</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/each}

<style>
	.sw { display: inline-block; width: 14px; height: 14px; margin-right: 8px; vertical-align: -2px; border: 1px solid var(--tr-outline); border-radius: 3px; }
	.same { color: var(--tr-on-surface-variant); }
</style>
