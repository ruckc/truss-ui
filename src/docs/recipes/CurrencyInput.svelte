<script lang="ts">
	import { CurrencyInput, Select } from '@ruckc/truss-ui';

	let price = $state<number | null>(1234.5);
	let locale = $state('en-US');
	let currency = $state('USD');
	let capped = $state<number | null>(null);

	const basic = `<CurrencyInput label="Price" bind:value={price} />
<!-- 1234.5 shows as "$1,234.50" when blurred and "1,234.5" while editing -->`;
	const intl = `<CurrencyInput label="Preis" locale="de-DE" currency="EUR" bind:value={price} />
<CurrencyInput label="価格" locale="ja-JP" currency="JPY" bind:value={price} /> <!-- no decimals -->`;
	const clamp = `<CurrencyInput label="Donation" min={5} max={500} bind:value={amount} />
<!-- on blur the amount is raised to 5 or lowered to 500, and onchange fires -->`;
	const remote = `<!-- SvelteKit remote form(): a hidden input posts the plain number (1234.5) -->
<CurrencyInput label="Price" {...f.price.as('number')} issues={f.price.issues()} />`;
</script>

<h2>Recipe: an amount in a locale and currency</h2>
<p>
	The separators, the symbol and the number of decimals come from <code>Intl</code> for the <code>locale</code> and <code>currency</code> you give (they default to
	<code>en-US</code> and <code>USD</code>, never the browser's, so the server and the client render the same text). Digits are grouped as you type with the
	caret kept in place; the full currency format shows when the field loses focus. The bound <code>value</code> is a plain number.
</p>
<div class="demo">
	<div style="display:flex;gap:12px;margin-bottom:12px">
		<Select label="Locale" bind:value={locale} searchable={false} options={[{ value: 'en-US', label: 'en-US' }, { value: 'de-DE', label: 'de-DE' }, { value: 'fr-FR', label: 'fr-FR' }, { value: 'ja-JP', label: 'ja-JP' }]} />
		<Select label="Currency" bind:value={currency} searchable={false} options={[{ value: 'USD', label: 'USD' }, { value: 'EUR', label: 'EUR' }, { value: 'JPY', label: 'JPY' }, { value: 'GBP', label: 'GBP' }]} />
	</div>
	<CurrencyInput label="Price" {locale} {currency} bind:value={price} />
	<p>Value: <code>{price}</code></p>
</div>
<pre><code>{basic}</code></pre>
<pre><code>{intl}</code></pre>

<h2>Recipe: limits</h2>
<p><code>min</code> and <code>max</code> clamp when the field loses focus. <code>allowNegative={'{false}'}</code> ignores the minus sign.</p>
<div class="demo">
	<CurrencyInput label="Donation" min={5} max={500} bind:value={capped} />
	<p>Value: <code>{capped}</code></p>
</div>
<pre><code>{clamp}</code></pre>

<h2>Recipe: in a remote form()</h2>
<pre><code>{remote}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
