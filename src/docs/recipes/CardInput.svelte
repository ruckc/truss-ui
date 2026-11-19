<script lang="ts">
	import { CardInput, type CardBrand } from '@ruckc/truss-ui';

	let number = $state('');
	let brand = $state<CardBrand>('unknown');

	const basic = `<CardInput label="Card number" bind:value={number} bind:brand={brand} />
<!-- value is digits only; brand is "visa", "mastercard", "amex", ... or "unknown" -->`;
	const remote = `<CardInput label="Card number" {...f.card.as('text')} issues={f.card.issues()} />`;
	const helpers = `import { detectCardBrand, formatCard, luhn, cardValid } from '@ruckc/truss-ui';

detectCardBrand('378282246310005'); // 'amex'
formatCard('378282246310005');       // '3782 822463 10005'
luhn('4242424242424242');            // true`;
</script>

<h2>Recipe: a card number with brand detection</h2>
<p>
	Digits are grouped by the brand the leading digits identify (4-4-4-4 for most, 4-6-5 for American Express) and the caret stays where you were typing. The brand
	is shown next to the field and bound through <code>brand</code>. After the field loses focus a number that fails the Luhn check is marked invalid
	("Check the card number"); turn that off with <code>checkDigit={'{false}'}</code>.
</p>
<div class="demo">
	<CardInput label="Card number" bind:value={number} bind:brand={brand} />
	<p>Brand: <code>{brand}</code>. Try <code>4242 4242 4242 4242</code> or <code>3782 822463 10005</code>.</p>
</div>
<pre><code>{basic}</code></pre>

<h2>Card data stays in the field</h2>
<p>
	The number lives only in the bound <code>value</code> and, when you set a <code>name</code>, in a hidden input for a native form post. The component never logs, stores
	or persists it, and puts it in no attribute other than the input's value (<code>autocomplete="cc-number"</code> lets the browser fill it). In production prefer a payment
	provider's hosted fields, which keep card numbers off your page entirely.
</p>
<pre><code>{remote}</code></pre>

<h2>The helpers</h2>
<pre><code>{helpers}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
