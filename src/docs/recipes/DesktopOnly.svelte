<script lang="ts">
	const basic = `<DesktopOnly what="The SQL workbench">
  <CodeEditor ... />
</DesktopOnly>`;
	const summary = `<DesktopOnly what="The SQL workbench" when={device.compactEditing}>
  {#snippet summary()}<CodeBlock code={sql} />{/snippet}
  <CodeEditor ... />
</DesktopOnly>`;
	const store = `import { device, configureDevice } from '@ruckc/truss-ui';

device.phone;          // viewport at or below the narrow breakpoint (640, or configureBreakpoints)
device.narrow;         // the same width query, whatever the device
device.coarse;         // (pointer: coarse): the primary pointer is a finger
device.fine;           // (pointer: fine)
device.hover;          // (hover: hover)
device.touch;          // (any-pointer: coarse): a touch screen is present
device.reducedMotion;  // (prefers-reduced-motion: reduce)
device.compactEditing; // a phone, or a coarse pointer under 1024px
device.settled;        // false on the server and in the first client render

// once, at startup, so the store agrees with your Shell breakpoint
configureDevice({ phone: '(max-width: 767px)', narrow: '(max-width: 767px)' });`;
	const css = `/* layout never needs the store: use a media query, which has no flash */
@media (pointer: coarse) { .row { min-height: 44px; } }`;
</script>

<h2>Recipe: gate a heavy editor on phones</h2>
<p>
	While the screen is unsupported, <code>DesktopOnly</code> never mounts its children, so a code editor, merge resolver or graph editor (and the bundle behind it) is not loaded on a phone.
	It shows a "needs a larger screen" message with <strong>Copy link</strong> (a toast on success, or a toast with the URL when the clipboard refuses) and <strong>Share</strong> (only where <code>navigator.share</code> exists).
	Put a <code>Toaster</code> in your app so the toasts show.
</p>
<pre><code>{basic}</code></pre>
<p>
	Without <code>when</code> the gate follows <code>device.compactEditing</code>, and the children wait for the device to settle right after hydration: the server and the first client render show nothing in their place (give the area a reserved height if layout shift matters).
	Pass <code>when</code> yourself to decide synchronously, and a <code>summary</code> snippet for a cheap read-only view under the message.
</p>
<pre><code>{summary}</code></pre>

<h2>Recipe: the device store</h2>
<p>
	<code>device</code> is a reactive store. It assumes a desktop with a mouse on the server and in the first client render, so hydration matches, then reads the media queries right after hydration and follows them live.
	Where there is no <code>matchMedia</code> (a unit-test DOM) it stays a desktop. <code>configureDevice</code> replaces any of the queries (<code>phone</code>, <code>narrow</code>, <code>compact</code>, <code>coarse</code>, <code>fine</code>, <code>hover</code>, <code>touch</code>, <code>reducedMotion</code>); <code>resetDevice</code> restores them.
</p>
<pre><code>{store}</code></pre>
<p>Use the store to decide what to mount or run. For layout and styling a CSS media query is better, because the server render is already right:</p>
<pre><code>{css}</code></pre>
