<script lang="ts">
	import { PinInput } from '@ruckc/truss-ui';

	let code = $state('');
	let done = $state('');

	const usage = `<PinInput
  bind:value={code}
  length={6}
  label="Verification code"
  hint="We sent it by SMS"
  oncomplete={(c) => verify(c)}
/>`;
	const variants = `<PinInput type="alphanumeric" length={8} label="Recovery code" />
<PinInput mask length={4} label="PIN" />
<!-- submit with a native form -->
<form method="post"><PinInput name="otp" label="Code" /></form>`;
</script>

<h2>Recipe: a one-time code</h2>
<p>
	Each box has <code>autocomplete="one-time-code"</code> and a numeric keyboard, so the code from an SMS is offered on a phone and lands in the focused box, where it spreads
	over all of them. Pasting does the same, and characters the <code>type</code> does not accept are dropped. <kbd>Backspace</kbd> steps back, the arrows, <kbd>Home</kbd> and
	<kbd>End</kbd> move between boxes. <code>oncomplete</code> runs once every box is filled.
</p>
<div class="demo">
	<PinInput bind:value={code} label="Verification code" hint="Try pasting 123456" oncomplete={(c) => (done = c)} />
	<p>Value: <code>{code || 'empty'}</code> · completed with: <code>{done || 'not yet'}</code></p>
</div>
<pre><code>{usage}</code></pre>

<h2>Recipe: other characters, masking and forms</h2>
<div class="demo">
	<PinInput type="alphanumeric" length={8} label="Recovery code" size="sm" />
	<PinInput mask length={4} label="PIN" />
</div>
<pre><code>{variants}</code></pre>
