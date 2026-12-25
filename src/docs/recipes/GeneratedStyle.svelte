<script lang="ts">
	import { ColorPicker, GeneratedStyle, safeColor } from '@ruckc/truss-ui';

	let picked = $state('#336699');
	const color = $derived(safeColor(picked) ?? '#336699');
	const code = `<script lang="ts">
  import { GeneratedStyle, safeColor } from '@ruckc/truss-ui';

  let { banner } = $props();                    // from the database
  const color = $derived(safeColor(banner.color) ?? '#336699'); // undefined unless it is only a colour
<\/script>

<GeneratedStyle css={\`.site-banner { border-inline-start: 8px solid \${color}; & a { text-decoration-color: \${color} } }\`} />
<div class="site-banner">{banner.text}</div>`;
</script>

<h2>Recipe: styles from runtime data under a strict CSP</h2>
<p>
	A policy without <code>'unsafe-inline'</code> blocks <code>style</code> attributes, and an app cannot know the colour an admin will pick at build time. <code>GeneratedStyle</code> renders the rule
	in a <code>&lt;style&gt;</code> element with the page's nonce (<code>setCspNonce</code> or <code>configureCsp</code>, see <a href="/docs/content-security-policy/">Content Security Policy</a>), on the server too.
	Without a nonce it is a plain <code>&lt;style&gt;</code>.
</p>
<div class="demo">
	<ColorPicker label="Banner colour" bind:value={picked} />
	<GeneratedStyle css={`.gs-demo-banner { border-inline-start: 8px solid ${color}; }`} />
	<div class="banner gs-demo-banner">Planned maintenance tonight at 22:00</div>
</div>
<pre><code>{code}</code></pre>
<ul>
	<li>Check every value you insert, as above: <code>safeColor</code> returns a colour (hex, a name, a colour function, <code>var(--x)</code>) or <code>undefined</code>, and <code>isSafeCssValue</code> tells whether any other value (a gradient, a length) can be written into a rule. The text is CSS: an unchecked one can restyle or cover the whole page, or load a URL.</li>
	<li>The rules are global, so use a class name of your own.</li>
	<li>One element per rule set, not one per row of a list: many stylesheets make style recalculation slow. For values that only change in the browser use <code>el.style.setProperty(…)</code>, which a policy does not block.</li>
</ul>

<style>
	.demo { display: grid; gap: 12px; justify-items: start; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.banner { padding: 12px 16px; background: var(--tr-surface-container); border-radius: var(--tr-radius-sm); }
</style>
