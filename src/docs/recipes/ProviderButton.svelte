<script lang="ts">
	import { ProviderButton } from '@ruckc/truss-ui';

	const code = `<!-- a server-side OAuth redirect: a real link -->
<ProviderButton provider="google" href="/auth/google" text="continue" theme="auto" />

<!-- a client-side flow -->
<ProviderButton provider="google" onclick={signIn} loading={busy} shape="pill" />

<!-- logo only: the wording becomes the aria-label -->
<ProviderButton provider="google" iconOnly shape="pill" href="/auth/google" />`;
</script>

<h2>Branding</h2>
<p>
	The button follows Google's sign-in branding guidelines: the multicolor G logo is used unmodified at 20px with 12px before it and 10px after it,
	the height is 40px, and the text is exactly "Sign in with Google", "Sign up with Google" or "Continue with Google" in Roboto Medium 14/20.
	<code>light</code>, <code>dark</code> and <code>neutral</code> use Google's fixed colours, so they do not follow the truss palette; <code>auto</code> picks light or dark from the truss colour scheme.
	Disabled and loading states never recolour the logo. Google asks that its button be at least as prominent as other sign-in options.
</p>
<p>
	<strong>Font:</strong> Roboto is not bundled with truss. Load Roboto Medium (weight 500) in your app, for example from your own fonts or a stylesheet you already use;
	until it loads the button falls back to Helvetica Neue, Arial and the truss sans stack.
</p>
<div class="demo">
	<ProviderButton provider="google" href="#" text="signin" />
	<ProviderButton provider="google" href="#" text="signup" theme="dark" shape="pill" />
	<ProviderButton provider="google" href="#" text="continue" theme="neutral" />
	<ProviderButton provider="google" href="#" theme="auto" iconOnly />
	<ProviderButton provider="google" href="#" theme="light" iconOnly shape="pill" />
	<ProviderButton provider="google" loading />
	<ProviderButton provider="google" disabled />
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { display: flex; flex-wrap: wrap; gap: 12px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
