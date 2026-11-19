<script lang="ts">
	import { PasswordInput, passwordStrength } from '@ruckc/truss-ui';

	let pw = $state('');
	const code = `<PasswordInput bind:value={pw} label="Password" strength autocomplete="new-password" />

<!-- your own policy: return a score from 0 to 4 and a label -->
<PasswordInput bind:value={pw} strength={(v) => (v.length > 14 ? { score: 4, label: 'Strong' } : { score: 1, label: 'Too short' })} />`;
</script>

<h2>Recipe: sign-up with a strength meter</h2>
<p>
	The eye button is a pressed-state toggle (<code>aria-pressed</code>) that switches the field between <code>password</code> and <code>text</code>; bind <code>visible</code> to read or drive it.
	<code>strength</code> adds a meter (<code>role="meter"</code>) using the built-in estimate <code>passwordStrength()</code>, or your own function. The estimate is a hint, not a policy.
	While the field has focus and Caps Lock is on, the hint line turns into a warning that is also announced politely. The default <code>autocomplete</code> is <code>current-password</code>: set <code>new-password</code> when signing up.
</p>
<div class="demo">
	<PasswordInput bind:value={pw} label="Password" strength autocomplete="new-password" />
	<p>Estimate: <code>{passwordStrength(pw).label}</code></p>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); max-width: 420px; }
</style>
