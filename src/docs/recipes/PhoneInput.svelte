<script lang="ts">
	import { PhoneInput, maskInput } from '@ruckc/truss-ui';

	let phone = $state('+15551234567');
	let uk = $state('');
	let date = $state('');

	const basic = `<PhoneInput label="Mobile" bind:value={phone} />
<!-- value is E.164: "+15551234567". The text shows "(555) 123-4567". -->`;
	const country = `<PhoneInput label="Mobile" country="44" bind:value={uk} />
<!-- digits typed without "+" get the +44 calling code; type "+" to start an international number -->`;
	const remote = `<!-- SvelteKit remote form(): the spread and issues; a hidden input posts the E.164 value -->
<PhoneInput label="Mobile" {...f.phone.as('tel')} issues={f.phone.issues()} />`;
	const action = `<script lang="ts">
  import { maskInput } from '@ruckc/truss-ui';
  let date = $state('');
<\/script>

<!-- 9 = digit, a = letter, * = letter or digit; anything else is a separator -->
<input aria-label="Date" {@attach maskInput(() => ({ pattern: '99/99/9999', onmask: (m) => (date = m.text) }))} />`;
	const helpers = `import { applyMask, reformat } from '@ruckc/truss-ui';

// pure and caret-safe: pass the edited text and where the caret is
const m = applyMask('(5559) 123-4567', '(999) 999-9999', 5);
// { text: '(555) 912-3456', caret: 7, raw: '5559123456', complete: true }

// any formatter: format() receives only the significant characters
reformat(text, caret, (sig) => sig.replace(/(..)(?=.)/g, '$1-'), (ch) => /\\d/.test(ch));`;
</script>

<h2>Recipe: a phone number as E.164</h2>
<p>
	<code>PhoneInput</code> groups the digits while you type and keeps the caret after the same digit, even when you type, paste or delete in the middle. Backspace
	over a separator removes the digit beside it. The bound <code>value</code> is the E.164 number (<code>+15551234567</code>), or <code>''</code> while empty.
</p>
<div class="demo">
	<PhoneInput label="Mobile" bind:value={phone} />
	<p>Value: <code>{phone}</code></p>
</div>
<pre><code>{basic}</code></pre>

<h2>Recipe: another country</h2>
<p>
	Digits typed without a <code>+</code> take the <code>country</code> calling code (default <code>1</code>, grouped <code>(555) 123-4567</code>; any other code is grouped in threes).
	Typing <code>+</code> starts an international number.
</p>
<div class="demo">
	<PhoneInput label="UK number" country="44" bind:value={uk} />
	<p>Value: <code>{uk || 'empty'}</code></p>
</div>
<pre><code>{country}</code></pre>

<h2>Recipe: in a remote form()</h2>
<p>
	Spread the field's <code>.as()</code> object and pass its <code>issues()</code>. With a <code>name</code> a hidden input carries the E.164 value, so a native
	post submits <code>+15551234567</code> rather than the grouped text.
</p>
<pre><code>{remote}</code></pre>

<h2>Recipe: your own mask</h2>
<p>
	The <code>maskInput</code> attachment masks any text input (<code>9</code> digit, <code>a</code> letter, <code>*</code> either, other characters are separators), and
	the pure <code>applyMask</code> and <code>reformat</code> helpers do the same for custom controls. The <code>mask</code> action
	(<code>use:mask=&#123;&#123; pattern &#125;&#125;</code>) is still exported and behaves the same, but Svelte 5.63 deprecates actions in favour of attachments.
</p>
<div class="demo">
	<input aria-label="Date" placeholder="dd/mm/yyyy" {@attach maskInput(() => ({ pattern: '99/99/9999', onmask: (m) => (date = m.text) }))} />
	<p>Value: <code>{date}</code></p>
</div>
<pre><code>{action}</code></pre>
<pre><code>{helpers}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	input[aria-label='Date'] { height: var(--tr-control-h); padding: 0 10px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); background: var(--tr-surface-container-low); color: var(--tr-on-surface); font: inherit; }
</style>
