<script lang="ts">
	import { ProviderButton, registerProvider } from '@ruckc/truss-ui';
	import type { ProviderSpec } from '@ruckc/truss-ui';

	const code = `<!-- a server-side OAuth redirect: a real link -->
<ProviderButton provider="google" href="/auth/google" text="continue" theme="auto" />

<!-- a client-side flow -->
<ProviderButton provider="github" onclick={signIn} loading={busy} shape="pill" />

<!-- logo only: the wording becomes the aria-label -->
<ProviderButton provider="apple" iconOnly shape="pill" href="/auth/apple" />`;

	const customCode = `<script lang="ts">
  import { ProviderButton, registerProvider, providers } from '@ruckc/truss-ui';
  import type { ProviderSpec } from '@ruckc/truss-ui';

  const okta: ProviderSpec = {
    name: 'Okta',
    label: { signin: 'Sign in with Okta', signup: 'Sign up with Okta', continue: 'Continue with Okta' },
    logo: oktaLogo, // a snippet rendering your own <svg>, or an icon name / IconDef; never {@html}
    themes: {
      light: { bg: '#FFFFFF', border: '#007DC1', fg: '#00297A' },
      dark: { bg: '#00297A', fg: '#FFFFFF' }
      // neutral is optional and falls back to light
    },
    font: '600 14px/20px Inter, system-ui, sans-serif', // fonts are never bundled
    radius: 6,                                           // rectangular radius in px (pill is always fully rounded)
    shapes: ['rectangular', 'pill'],                     // other shapes fall back to the first one listed
    height: 40, logoSize: 20, padding: [12, 12], gap: 10
  };
  // register once at startup so provider="okta" works everywhere
  registerProvider('okta', okta);
<\/script>

{#snippet oktaLogo({ id, iconOnly })}
  <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="#007DC1" /></svg>
{/snippet}

<ProviderButton provider="okta" href="/auth/okta" />          <!-- by registered id -->
<ProviderButton provider={okta} text="continue" theme="dark" /> <!-- by object, no registration -->
<ProviderButton provider={{ ...providers.github, label: 'Log in with GitHub' }} /> <!-- tweak a built-in -->`;

	const okta: ProviderSpec = {
		name: 'Okta',
		label: { signin: 'Sign in with Okta', signup: 'Sign up with Okta', continue: 'Continue with Okta' },
		logo: 'key',
		themes: { light: { bg: '#FFFFFF', border: '#007DC1', fg: '#00297A' }, dark: { bg: '#00297A', fg: '#FFFFFF' } },
		radius: 6
	};
	registerProvider('docs-okta', okta);
</script>

<h2>Branding</h2>
<p>
	Each built-in provider follows its owner's official branding guidelines: the logo is used unmodified, the wording is only what the guideline allows, and the colours, sizes and fonts are the guideline's.
	<code>theme</code> (<code>light</code>, <code>dark</code>, <code>neutral</code>, <code>auto</code>), <code>shape</code>, <code>text</code> and <code>iconOnly</code> are mapped onto what each guideline permits;
	where an option is not allowed the provider uses the closest allowed value (tables below). The fixed colours do not follow the truss palette; <code>auto</code> picks per colour scheme as noted.
	Disabled and loading states never recolour the logo. Fonts are never bundled: each button names the font its guideline calls for and falls back to a system stack.
	Check each owner's current guidelines before shipping, since brands change them.
</p>
<div class="demo">
	<ProviderButton provider="google" href="#" text="signin" />
	<ProviderButton provider="microsoft" href="#" />
	<ProviderButton provider="apple" href="#" text="signin" theme="dark" />
	<ProviderButton provider="facebook" href="#" text="signin" />
	<ProviderButton provider="github" href="#" text="signin" theme="dark" />
</div>
<div class="demo">
	<ProviderButton provider="google" href="#" text="signup" theme="dark" shape="pill" />
	<ProviderButton provider="apple" href="#" text="continue" theme="light" shape="pill" />
	<ProviderButton provider="github" href="#" text="continue" theme="neutral" shape="pill" />
	<ProviderButton provider="facebook" href="#" text="continue" theme="dark" shape="pill" />
	<ProviderButton provider="microsoft" href="#" theme="dark" />
</div>
<div class="demo">
	<ProviderButton provider="google" href="#" theme="auto" iconOnly />
	<ProviderButton provider="microsoft" href="#" theme="auto" iconOnly />
	<ProviderButton provider="apple" href="#" theme="auto" iconOnly shape="pill" />
	<ProviderButton provider="facebook" href="#" theme="auto" iconOnly shape="pill" />
	<ProviderButton provider="github" href="#" theme="auto" iconOnly shape="pill" />
	<ProviderButton provider="apple" loading />
	<ProviderButton provider="github" disabled />
</div>
<pre><code>{code}</code></pre>

<h3>Google</h3>
<p>
	Source: Google Identity "Sign in with Google" branding guidelines. The multicolor G (the asset bundle's paths, unmodified) is 20px with 12px before it and 10px after it; the button is 40px tall;
	the text is exactly "Sign in with Google", "Sign up with Google" or "Continue with Google" in Roboto Medium 14/20 (load Roboto 500 in your app; it falls back to Helvetica Neue, Arial and the truss sans stack).
	<code>light</code>, <code>dark</code> and <code>neutral</code> use Google's fixed colours; <code>auto</code> is light or dark.
</p>

<h3>Microsoft</h3>
<p>Source: Microsoft Learn, "Sign in with Microsoft branding guidelines" (Microsoft identity platform / Entra ID). The four-square logo is the <code>ms-symbollockup_mssymbol</code> asset's shapes, unmodified, 21px with 12px before and after it and a 12px gap (the sign-in lockup's redlines). Segoe UI Semibold 15px, 41px tall, square corners.</p>
<table>
	<thead><tr><th>Prop</th><th>Value</th></tr></thead>
	<tbody>
		<tr><td><code>text</code></td><td>The guidelines allow "Sign in with Microsoft" (or the short "Sign in"): <code>signin</code>, <code>signup</code> and <code>continue</code> all read "Sign in with Microsoft" (the long form is used; Microsoft has no sign-up or continue wording).</td></tr>
		<tr><td><code>theme</code></td><td><code>light</code>: white, 1px #8C8C8C border, #5E5E5E text. <code>dark</code>: #2F2F2F, white text, no border. <code>neutral</code> falls back to <code>light</code>. <code>auto</code> is light or dark.</td></tr>
		<tr><td><code>shape</code></td><td>The assets are square-cornered: <code>pill</code> falls back to <code>rectangular</code> (0 radius), also with <code>iconOnly</code> (a square).</td></tr>
		<tr><td><code>iconOnly</code></td><td>The logo alone, 41px square. The guidelines only show the lockup with text, so this is an extrapolation; the wording becomes the <code>aria-label</code>.</td></tr>
		<tr><td>Font</td><td>Segoe UI, weight 600, 15px (system fallbacks; not bundled).</td></tr>
	</tbody>
</table>

<h3>Apple</h3>
<p>Source: Apple Human Interface Guidelines, "Sign in with Apple" (buttons and custom buttons) and the Sign in with Apple logo artwork from Apple Design Resources (paths unmodified; black or white follows the button). 44px tall (the recommended height), title 43% of the height (19px) in the system font, at least 8% margin after the title, the logo file's own padding before it.</p>
<table>
	<thead><tr><th>Prop</th><th>Value</th></tr></thead>
	<tbody>
		<tr><td><code>text</code></td><td>"Sign in with Apple", "Sign up with Apple", "Continue with Apple": all three exist, no fallback.</td></tr>
		<tr><td><code>theme</code></td><td><code>light</code>: the white style with a black outline. <code>dark</code>: the black style. <code>neutral</code> falls back to <code>light</code> (white with outline). <code>auto</code>: black in a light colour scheme and the plain white style in a dark one (the button contrasts the page).</td></tr>
		<tr><td><code>shape</code></td><td><code>rectangular</code> has a 6px radius; <code>pill</code> is the capsule the system web button can be given by setting its corner radius. <code>iconOnly</code> may be a square or circle.</td></tr>
		<tr><td><code>iconOnly</code></td><td>The logo-only artwork in a 44px square or circle.</td></tr>
		<tr><td>Font</td><td>The system font (<code>-apple-system</code>, SF Pro), weight 500, 19px.</td></tr>
	</tbody>
</table>

<h3>Facebook</h3>
<p>Source: Meta for Developers, "Facebook Login user experience" (button guidelines) and the Meta Facebook Brand Asset Pack (the secondary logo, a white disc with a transparent "f", paths unmodified; only the artboard is cropped by the viewBox). The logo comes before the call to action, 20px, with an 8px gap (more than the quarter-width clear space).</p>
<table>
	<thead><tr><th>Prop</th><th>Value</th></tr></thead>
	<tbody>
		<tr><td><code>text</code></td><td>The preferred labels are "Login with Facebook" (<code>signin</code>) and "Continue with Facebook" (<code>continue</code>). <code>signup</code> falls back to "Continue with Facebook".</td></tr>
		<tr><td><code>theme</code></td><td><code>light</code>: Facebook blue (#1877F2) with white text and logo. <code>dark</code>: the sanctioned black and white fallback. <code>neutral</code> falls back to <code>light</code>. <code>auto</code> is Facebook blue in both colour schemes.</td></tr>
		<tr><td><code>shape</code></td><td>The guidelines give no radius: <code>rectangular</code> is 4px, <code>pill</code> allowed.</td></tr>
		<tr><td><code>iconOnly</code></td><td>The guidelines forbid the "f" without a call to action ("don't use the logo on a button without an appropriate call to action"); <code>iconOnly</code> is still provided for compact layouts with the wording as its accessible name, so use it deliberately.</td></tr>
		<tr><td>Font</td><td>Not specified by Facebook; Helvetica / Arial bold (600) 14px for legibility, 40px tall.</td></tr>
	</tbody>
</table>

<h3>GitHub</h3>
<p>Source: GitHub brand toolkit, "Logo" usage guidelines (brand.github.com) and the GitHub Logos pack (the Invertocat path, unmodified; the guidelines allow only black or white, picked for contrast). The guidelines have no button spec, wording or palette; the wording is github.com's own and the colours and radius follow GitHub's Primer UI.</p>
<table>
	<thead><tr><th>Prop</th><th>Value</th></tr></thead>
	<tbody>
		<tr><td><code>text</code></td><td>"Sign in with GitHub", "Sign up with GitHub", "Continue with GitHub".</td></tr>
		<tr><td><code>theme</code></td><td><code>light</code>: white with a #D1D9E0 border and a black Invertocat. <code>dark</code>: #24292F with a white Invertocat. <code>neutral</code>: #F6F8FA with a black one. <code>auto</code> is light or dark.</td></tr>
		<tr><td><code>shape</code></td><td><code>rectangular</code> is 6px; <code>pill</code> allowed.</td></tr>
		<tr><td><code>iconOnly</code></td><td>The Invertocat in a 40px square or circle.</td></tr>
		<tr><td>Font</td><td>The system font stack (Segoe UI, Noto Sans, Helvetica), weight 500, 14px.</td></tr>
	</tbody>
</table>

<h2>Custom providers</h2>
<p>
	<code>provider</code> also takes a <code>ProviderSpec</code> object, or the id of one you pass to <code>registerProvider(id, spec)</code> at startup (a static lookup, safe for SSR).
	The built-in <code>providers</code> table is made of the same specs, so you can spread one to tweak it.
	The <code>logo</code> is a snippet that renders your own <code>&lt;svg&gt;</code> (it receives <code>{'{ id, iconOnly }'}</code>; use <code>id</code> to prefix any SVG ids) or an icon source (a built-in icon name or an <code>IconDef</code>); it is never injected as HTML.
	You are responsible for following the identity provider's own brand rules for a custom provider (logo, wording, colours, sizes). An unknown id renders a plain text button named after it.
</p>
<div class="demo">
	<ProviderButton provider="docs-okta" href="#" />
	<ProviderButton provider={okta} text="continue" theme="dark" shape="pill" />
	<ProviderButton provider={{ ...okta, label: 'SSO login' }} iconOnly />
</div>
<pre><code>{customCode}</code></pre>

<style>
	.demo { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	table { border-collapse: collapse; margin: 8px 0 16px; font-size: 0.9em; }
	th, td { text-align: left; vertical-align: top; padding: 6px 10px; border: 1px solid var(--tr-outline-variant); }
</style>
